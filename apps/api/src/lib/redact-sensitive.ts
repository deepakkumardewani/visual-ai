import { LOGS_REDACT_MAX_DEPTH } from "./web-log-constants.js"

const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi
const JWT_PATTERN = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const DEPTH_LIMIT_PLACEHOLDER = "[depth-limit]"

/** Bearer runs first so its token is not half-matched by the JWT rule. */
export function redactString(value: string): string {
    return value
        .replace(BEARER_PATTERN, "Bearer [redacted]")
        .replace(JWT_PATTERN, "[jwt]")
        .replace(EMAIL_PATTERN, "[email]")
}

/** Redacts every string value in a JSON-like structure; deeper than the bound is dropped. */
export function redactDeep(value: unknown, depth = 0): unknown {
    if (typeof value === "string") return redactString(value)
    if (value === null || typeof value !== "object") return value
    if (depth >= LOGS_REDACT_MAX_DEPTH) return DEPTH_LIMIT_PLACEHOLDER
    if (Array.isArray(value)) return value.map((item) => redactDeep(item, depth + 1))
    return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, redactDeep(item, depth + 1)]),
    )
}
