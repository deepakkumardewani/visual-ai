/**
 * Wire contract for the public POST /logs ingest, shared by the web shipper (which truncates to
 * these caps) and the API zod schema (which enforces them). All string caps are in UTF-16 code
 * units (`.length`), including the meta cap, which is compared against serialized JSON length.
 */
export const WEB_LOGS_PATH = '/logs';
export const WEB_LOG_LEVELS = ['warn', 'error'] as const;
export type WebLogLevel = (typeof WEB_LOG_LEVELS)[number];
export const WEB_LOG_UNKNOWN_RELEASE = 'unknown';

export const WEB_LOGS_MAX_EVENTS = 50;
export const WEB_LOGS_MAX_BODY_BYTES = 64 * 1024;

export const WEB_LOGS_MAX_MESSAGE_CHARS = 2000;
export const WEB_LOGS_MAX_STACK_CHARS = 8000;
export const WEB_LOGS_MAX_META_CHARS = 4000;
export const WEB_LOGS_MAX_SCOPE_CHARS = 100;
export const WEB_LOGS_MAX_ROUTE_CHARS = 300;
export const WEB_LOGS_MAX_USER_AGENT_CHARS = 400;
export const WEB_LOGS_MAX_RELEASE_CHARS = 100;
export const WEB_LOGS_MAX_REQUEST_ID_CHARS = 100;
export const WEB_LOGS_MAX_SOURCE_CHARS = 100;
export const WEB_LOGS_MAX_COMPONENT_CHARS = 200;
export const WEB_LOGS_MAX_TIMESTAMP_CHARS = 40;
