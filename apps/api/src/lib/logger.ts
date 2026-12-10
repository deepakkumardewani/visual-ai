import { createRequire } from "node:module"
import pino from "pino"
import type PinoPretty from "pino-pretty"

import { env } from "../config/env.js"
import { API_SERVICE_NAME, buildBaseFields, createAxiomTransport } from "./axiom-transport.js"

export {
    closeLogTransports,
    createAxiomLogger,
    isRemoteLoggingEnabled,
    isWebShippingEnabled,
    remoteLoggingStatusMessage,
} from "./axiom-transport.js"

const isDevelopment = env.NODE_ENV !== "production"

/** Fields added for Axiom only; hidden in pretty output so terminals look as before. */
const PRETTY_IGNORED_FIELDS = "pid,hostname,module,env,service,release"
const STDOUT_FD = 1

/**
 * Dev: compact single-line human logs to stdout (terminal).
 * Prod: JSON lines to stdout — let the process manager / platform capture them.
 * Don't write log files from the app; tee/rotate externally if you need persistence.
 * Axiom (when configured) gets raw JSON through a worker-thread transport, so stdout
 * stays on the main thread and crash logs are never lost in a worker.
 */
const pinoConfig: pino.LoggerOptions = {
    level: env.LOG_LEVEL,
    base: buildBaseFields(API_SERVICE_NAME),
    redact: {
        paths: [
            "req.headers.authorization",
            "req.headers.cookie",
            'req.headers["x-api-key"]',
            'req.headers["x-auth-token"]',
        ],
        remove: true,
    },
}

/** Loaded lazily so production never imports the pretty-printer it does not use. */
function createPrettyStream(): pino.DestinationStream {
    const pretty = createRequire(import.meta.url)("pino-pretty") as typeof PinoPretty
    return pretty({
        colorize: true,
        singleLine: true,
        translateTime: "SYS:HH:MM:ss.l",
        ignore: PRETTY_IGNORED_FIELDS,
        messageFormat: "{msg}",
    })
}

const stdoutStream: pino.DestinationStream = isDevelopment
    ? createPrettyStream()
    : pino.destination(STDOUT_FD)

// multistream entries default to "info", which would drop debug lines; match LOG_LEVEL explicitly.
const axiomStream = createAxiomTransport(env.AXIOM_DATASET_API)
// env.LOG_LEVEL is a free-form string; pino validates it when the logger is built.
const streamLevel = env.LOG_LEVEL as pino.Level
const streams: pino.StreamEntry[] = [{ level: streamLevel, stream: stdoutStream }]
if (axiomStream) streams.push({ level: streamLevel, stream: axiomStream })

export const logger = pino(pinoConfig, pino.multistream(streams))

export function createLogger(module: string) {
    return logger.child({ module })
}

/** Short id for terminal readability (full UUID still available in JSON prod logs if passed). */
export function shortId(id: string | undefined, len = 8): string {
    if (!id) return "-"
    return id.slice(0, len)
}
