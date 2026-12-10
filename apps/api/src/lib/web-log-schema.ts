import { WEB_LOG_LEVELS } from "@visual-ai/shared"
import { z } from "zod"

import {
    LOGS_MAX_COMPONENT_CHARS,
    LOGS_MAX_EVENTS,
    LOGS_MAX_MESSAGE_CHARS,
    LOGS_MAX_RELEASE_CHARS,
    LOGS_MAX_REQUEST_ID_CHARS,
    LOGS_MAX_ROUTE_CHARS,
    LOGS_MAX_SCOPE_CHARS,
    LOGS_MAX_SOURCE_CHARS,
    LOGS_MAX_STACK_CHARS,
    LOGS_MAX_TIMESTAMP_CHARS,
    LOGS_MAX_USER_AGENT_CHARS,
} from "./web-log-constants.js"

/**
 * Unknown keys (userId, ipHash, env, service, receivedAt...) are stripped by zod's default
 * object behaviour, so a client can never inject server-owned fields.
 * Over-long strings reject the batch (the real client truncates first, so only abuse hits this).
 */
export const webLogEventSchema = z.object({
    level: z.enum(WEB_LOG_LEVELS),
    scope: z.string().max(LOGS_MAX_SCOPE_CHARS),
    message: z.string().max(LOGS_MAX_MESSAGE_CHARS),
    meta: z.unknown().optional(),
    stack: z.string().max(LOGS_MAX_STACK_CHARS).optional(),
    timestamp: z.string().max(LOGS_MAX_TIMESTAMP_CHARS),
    route: z.string().max(LOGS_MAX_ROUTE_CHARS),
    release: z.string().max(LOGS_MAX_RELEASE_CHARS),
    userAgent: z.string().max(LOGS_MAX_USER_AGENT_CHARS),
    requestId: z.string().max(LOGS_MAX_REQUEST_ID_CHARS).optional(),
    source: z.string().max(LOGS_MAX_SOURCE_CHARS).optional(),
    component: z.string().max(LOGS_MAX_COMPONENT_CHARS).optional(),
})

export const webLogBatchSchema = z.object({
    events: z.array(webLogEventSchema).min(1).max(LOGS_MAX_EVENTS),
})

export type WebLogEvent = z.infer<typeof webLogEventSchema>
