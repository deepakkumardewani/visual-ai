import express, { Router, type NextFunction, type Request, type Response } from "express"

import { allowedOrigins } from "../config/allowed-origins.js"
import { asyncHandler } from "../lib/async-handler.js"
import { BadRequestError, ForbiddenError } from "../lib/errors.js"
import { isWebShippingEnabled } from "../lib/logger.js"
import { LOGS_MAX_BODY } from "../lib/web-log-constants.js"
import { webLogBatchSchema } from "../lib/web-log-schema.js"
import { optionalAuth } from "../middlewares/clerk.js"
import { logsRateLimiter } from "../middlewares/rate-limit.js"
import { forwardWebLogs, isWithinDailyCap } from "../services/web-log-service.js"

export const logsRouter = Router()

const BEARER_PREFIX = /^Bearer\s+\S/i
const NO_CONTENT = 204

/** Runs before auth and body parsing so a disallowed origin never costs Clerk or parser work. */
function requireAllowedOrigin(req: Request, _res: Response, next: NextFunction): void {
    const origin = req.headers.origin
    if (!origin || !allowedOrigins.includes(origin)) {
        next(new ForbiddenError("Origin not allowed"))
        return
    }
    next()
}

/** With shipping off there is nowhere to send events: skip auth, parsing and Redis entirely. */
function skipWhenShippingDisabled(_req: Request, res: Response, next: NextFunction): void {
    if (isWebShippingEnabled) {
        next()
        return
    }
    res.status(NO_CONTENT).end()
}

function parseBatch(body: unknown) {
    if (typeof body !== "string") throw new BadRequestError("Expected a JSON body")
    let json: unknown
    try {
        json = JSON.parse(body)
    } catch {
        throw new BadRequestError("Malformed JSON")
    }
    const parsed = webLogBatchSchema.safeParse(json)
    if (!parsed.success) throw new BadRequestError("Invalid log batch")
    return parsed.data
}

/**
 * Only a Bearer-authenticated request may carry a userId: Clerk's optionalAuth also reads the
 * __session cookie, which a same-site beacon could send, and beacons must stay anonymous.
 */
function resolveUserId(req: Request): string | undefined {
    if (!BEARER_PREFIX.test(req.headers.authorization ?? "")) return undefined
    return req.auth?.userId ?? undefined
}

async function handleLogs(req: Request, res: Response): Promise<void> {
    const { events } = parseBatch(req.body)
    if (await isWithinDailyCap(events.length)) {
        forwardWebLogs(events, {
            userId: resolveUserId(req),
            ip: req.ip,
            // genReqId always yields a string; skip the field rather than stringify anything else
            ingestReqId: typeof req.id === "string" ? req.id : undefined,
        })
    }
    res.status(NO_CONTENT).end()
}

logsRouter.post(
    "/",
    logsRateLimiter,
    requireAllowedOrigin,
    skipWhenShippingDisabled,
    optionalAuth,
    express.text({ type: ["text/plain", "application/json"], limit: LOGS_MAX_BODY }),
    asyncHandler(handleLogs),
)
