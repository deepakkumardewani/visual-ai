import { fileURLToPath } from "node:url"
import path from "node:path"
import os from "node:os"
import { WEB_LOG_UNKNOWN_RELEASE } from "@visual-ai/shared"
import pino from "pino"
import type { DestinationStream } from "pino"

import { env } from "../config/env.js"

export const API_SERVICE_NAME = "api"
/** Upper bound for flushing transports on shutdown so a dead network can't hang the exit. */
export const TRANSPORT_CLOSE_TIMEOUT_MS = 5000

const LOCAL_TARGET_BASENAME = "axiom-transport-target"
const PACKAGE_TARGET = "@axiomhq/pino"
const TYPESCRIPT_EXTENSION = ".ts"

/**
 * Compiled dist uses our wrapper (reports ingest errors once). Under tsx/vitest this module is
 * .ts, and pino's worker can't load a .ts target without ts-node, so dev falls back to the plain
 * package target: same shipping, but the client's default per-flush console.error.
 */
function resolveTransportTarget(): string {
    const extension = path.extname(fileURLToPath(import.meta.url))
    if (extension === TYPESCRIPT_EXTENSION) return PACKAGE_TARGET
    return fileURLToPath(new URL(`./${LOCAL_TARGET_BASENAME}${extension}`, import.meta.url))
}

type ClosableTransport = ReturnType<typeof pino.transport>

const openTransports: ClosableTransport[] = []

/** Tests must never open a worker thread or ship to Axiom, even if the dev .env has a token. */
const isTestEnvironment = env.NODE_ENV === "test"

/** Shipping to a dataset needs the token and the dataset name, and never happens under test. */
function canShipTo(dataset: string | undefined): boolean {
    return !isTestEnvironment && Boolean(env.AXIOM_TOKEN && dataset)
}

export const isRemoteLoggingEnabled = canShipTo(env.AXIOM_DATASET_API)

/** Whether browser log events are forwarded; when false /logs can skip all work and just 204. */
export const isWebShippingEnabled = canShipTo(env.AXIOM_DATASET_WEB)

export const remoteLoggingStatusMessage = isRemoteLoggingEnabled
    ? `Remote logging enabled (Axiom dataset "${env.AXIOM_DATASET_API}")`
    : "Remote logging disabled (AXIOM_TOKEN or AXIOM_DATASET_API not set)"

/** Fields on every shipped line, so users can filter by env/service/release in Axiom. */
export function buildBaseFields(service: string) {
    return {
        pid: process.pid,
        hostname: os.hostname(),
        env: env.NODE_ENV,
        service,
        release: env.RELEASE ?? WEB_LOG_UNKNOWN_RELEASE,
    }
}

/** Returns a worker-thread stream shipping raw JSON to `dataset`, or null when shipping is off. */
export function createAxiomTransport(dataset: string | undefined): DestinationStream | null {
    if (!canShipTo(dataset)) return null

    const transport = pino.transport({
        target: resolveTransportTarget(),
        options: { token: env.AXIOM_TOKEN, dataset, edgeUrl: env.AXIOM_EDGE_URL },
    })
    // An unhandled worker 'error' would crash the API; shipping must never do that.
    transport.on("error", (err: Error) => {
        console.error(`[axiom-transport] worker for dataset "${dataset}" failed: ${err.message}`)
    })
    openTransports.push(transport)
    return transport
}

interface AxiomLoggerOptions {
    dataset: string | undefined
    service: string
    /** Ship `level` as "warn"/"error" instead of pino's numeric 40/50, so APL can filter by name. */
    levelAsLabel?: boolean
    /** Drop the API's own release from the base so each event can carry its own (web builds differ). */
    omitBaseRelease?: boolean
}

/** A pino logger that only ships to Axiom (no stdout); a silent no-op logger when disabled. */
export function createAxiomLogger({
    dataset,
    service,
    levelAsLabel = false,
    omitBaseRelease = false,
}: AxiomLoggerOptions): pino.Logger {
    const transport = createAxiomTransport(dataset)
    if (!transport) return pino({ level: "silent" })
    const { release: _apiRelease, ...baseWithoutRelease } = buildBaseFields(service)
    return pino(
        {
            level: "trace",
            base: omitBaseRelease ? baseWithoutRelease : buildBaseFields(service),
            ...(levelAsLabel
                ? { formatters: { level: (label: string) => ({ level: label }) } }
                : {}),
        },
        transport,
    )
}

function closeTransport(transport: ClosableTransport): Promise<void> {
    return new Promise((resolve) => {
        const timer = setTimeout(resolve, TRANSPORT_CLOSE_TIMEOUT_MS)
        transport.once("close", () => {
            clearTimeout(timer)
            resolve()
        })
        transport.end()
    })
}

/** Flushes and ends every open Axiom transport; bounded so shutdown can't hang. */
export async function closeLogTransports(): Promise<void> {
    const transports = openTransports.splice(0)
    await Promise.all(transports.map(closeTransport))
}
