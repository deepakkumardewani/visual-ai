import {
    WEB_LOGS_MAX_BODY_BYTES,
    WEB_LOGS_MAX_COMPONENT_CHARS,
    WEB_LOGS_MAX_EVENTS,
    WEB_LOGS_MAX_MESSAGE_CHARS,
    WEB_LOGS_MAX_META_CHARS,
    WEB_LOGS_MAX_RELEASE_CHARS,
    WEB_LOGS_MAX_REQUEST_ID_CHARS,
    WEB_LOGS_MAX_ROUTE_CHARS,
    WEB_LOGS_MAX_SCOPE_CHARS,
    WEB_LOGS_MAX_SOURCE_CHARS,
    WEB_LOGS_MAX_STACK_CHARS,
    WEB_LOGS_MAX_TIMESTAMP_CHARS,
    WEB_LOGS_MAX_USER_AGENT_CHARS,
} from "@visual-ai/shared"

/** Ingest limits come from the shared wire contract (single source of truth with the web client). */
export const LOGS_MAX_BODY = `${WEB_LOGS_MAX_BODY_BYTES}b`
export const LOGS_MAX_EVENTS = WEB_LOGS_MAX_EVENTS
export const LOGS_MAX_MESSAGE_CHARS = WEB_LOGS_MAX_MESSAGE_CHARS
export const LOGS_MAX_STACK_CHARS = WEB_LOGS_MAX_STACK_CHARS
/** Serialized meta (JSON string length) over this is replaced by a truncated preview instead of rejecting the batch. */
export const LOGS_MAX_META_CHARS = WEB_LOGS_MAX_META_CHARS
export const LOGS_MAX_SCOPE_CHARS = WEB_LOGS_MAX_SCOPE_CHARS
export const LOGS_MAX_ROUTE_CHARS = WEB_LOGS_MAX_ROUTE_CHARS
export const LOGS_MAX_USER_AGENT_CHARS = WEB_LOGS_MAX_USER_AGENT_CHARS
export const LOGS_MAX_RELEASE_CHARS = WEB_LOGS_MAX_RELEASE_CHARS
export const LOGS_MAX_REQUEST_ID_CHARS = WEB_LOGS_MAX_REQUEST_ID_CHARS
export const LOGS_MAX_SOURCE_CHARS = WEB_LOGS_MAX_SOURCE_CHARS
export const LOGS_MAX_COMPONENT_CHARS = WEB_LOGS_MAX_COMPONENT_CHARS
export const LOGS_MAX_TIMESTAMP_CHARS = WEB_LOGS_MAX_TIMESTAMP_CHARS

/** Global ceiling across all clients, so a distributed flood cannot run up the Axiom bill. */
export const LOGS_DAILY_EVENT_CAP = 50_000
export const LOGS_DAILY_KEY_TTL_SECONDS = 2 * 24 * 60 * 60

/** Truncated sha256 is enough to group events by client without being a usable identifier. */
export const LOGS_IP_HASH_HEX_LENGTH = 16
export const LOGS_REDACT_MAX_DEPTH = 6
export const LOGS_SERVICE_NAME = "web"
