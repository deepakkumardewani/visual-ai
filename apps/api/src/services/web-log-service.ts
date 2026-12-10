import { createHmac } from "node:crypto"

import { env } from "../config/env.js"
import { redisClient } from "../config/redis.js"
import { createAxiomLogger, createLogger } from "../lib/logger.js"
import { redactDeep, redactString } from "../lib/redact-sensitive.js"
import {
    LOGS_DAILY_EVENT_CAP,
    LOGS_DAILY_KEY_TTL_SECONDS,
    LOGS_IP_HASH_HEX_LENGTH,
    LOGS_MAX_META_CHARS,
    LOGS_SERVICE_NAME,
} from "../lib/web-log-constants.js"
import type { WebLogEvent } from "../lib/web-log-schema.js"

const log = createLogger("web-log-service")

// Per-event release comes from the web build, so the API's release must not sit in the base.
const webLogger = createAxiomLogger({
    dataset: env.AXIOM_DATASET_WEB,
    service: LOGS_SERVICE_NAME,
    levelAsLabel: true,
    omitBaseRelease: true,
})

interface ForwardContext {
    userId?: string
    ip?: string
    ingestReqId?: string
}

/** HMAC-SHA256 of the ip keyed by the salt. Without a salt an IPv4 hash is brute-forceable, so the IP is omitted. */
export function hashIp(ip: string | undefined, salt: string | undefined): string | undefined {
    if (!ip || !salt) return undefined
    return createHmac("sha256", salt).update(ip).digest("hex").slice(0, LOGS_IP_HASH_HEX_LENGTH)
}

/** Oversized meta becomes a string preview: the batch still lands, the bulk is dropped. */
export function capMeta(meta: unknown): unknown {
    if (meta === undefined) return undefined
    const serialized = JSON.stringify(meta)
    if (serialized.length <= LOGS_MAX_META_CHARS) return meta
    return { truncated: true, preview: serialized.slice(0, LOGS_MAX_META_CHARS) }
}

function utcDay(now: Date): string {
    return now.toISOString().slice(0, 10)
}

/**
 * Counts events against the global daily cap. Fails open on Redis errors: dropping client
 * diagnostics is worse than briefly exceeding the cap, and the per-IP limiter still applies.
 */
export async function isWithinDailyCap(eventCount: number, now = new Date()): Promise<boolean> {
    const key = `${env.QUEUE_PREFIX}:logs:daily:${utcDay(now)}`
    try {
        const results = await redisClient
            .multi()
            .incrby(key, eventCount)
            .expire(key, LOGS_DAILY_KEY_TTL_SECONDS)
            .exec()
        const total = Number(results?.[0]?.[1])
        if (!Number.isFinite(total)) throw new Error("Unexpected Redis INCRBY reply")
        // Warn once per day: only the batch that crosses the cap logs.
        if (total > LOGS_DAILY_EVENT_CAP && total - eventCount <= LOGS_DAILY_EVENT_CAP) {
            log.warn({ cap: LOGS_DAILY_EVENT_CAP }, "Web log daily cap reached; dropping events")
        }
        return total <= LOGS_DAILY_EVENT_CAP
    } catch (err) {
        log.error({ err, key }, "Web log daily cap check failed; accepting events (fail open)")
        return true
    }
}

function buildRecord(event: WebLogEvent, context: ForwardContext) {
    const {
        level: _level,
        message: _message,
        meta,
        stack,
        route,
        component,
        source,
        ...rest
    } = event
    return {
        ...rest,
        ...(route !== undefined && { route: redactString(route) }),
        ...(component !== undefined && { component: redactString(component) }),
        ...(source !== undefined && { source: redactString(source) }),
        ...(meta !== undefined && { meta: capMeta(redactDeep(meta)) }),
        ...(stack !== undefined && { stack: redactString(stack) }),
        // Server-owned fields come last so nothing above can override them.
        receivedAt: new Date().toISOString(),
        userId: context.userId,
        ipHash: hashIp(context.ip, env.LOGS_IP_SALT),
        ingestReqId: context.ingestReqId,
    }
}

/** Synchronous hand-off to the pino transport; no network I/O on the request path. */
export function forwardWebLogs(events: WebLogEvent[], context: ForwardContext): void {
    for (const event of events) {
        webLogger[event.level](buildRecord(event, context), redactString(event.message))
    }
}
