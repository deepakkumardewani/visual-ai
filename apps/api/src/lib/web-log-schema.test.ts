import {
    WEB_LOGS_MAX_COMPONENT_CHARS,
    WEB_LOGS_MAX_EVENTS,
    WEB_LOGS_MAX_MESSAGE_CHARS,
    WEB_LOGS_MAX_RELEASE_CHARS,
    WEB_LOGS_MAX_REQUEST_ID_CHARS,
    WEB_LOGS_MAX_ROUTE_CHARS,
    WEB_LOGS_MAX_SCOPE_CHARS,
    WEB_LOGS_MAX_SOURCE_CHARS,
    WEB_LOGS_MAX_STACK_CHARS,
    WEB_LOGS_MAX_TIMESTAMP_CHARS,
    WEB_LOGS_MAX_USER_AGENT_CHARS,
} from "@visual-ai/shared"
import { describe, expect, it } from "vitest"

import { webLogBatchSchema } from "./web-log-schema.js"

const maximalEvent = () => ({
    level: "error",
    scope: "s".repeat(WEB_LOGS_MAX_SCOPE_CHARS),
    message: "m".repeat(WEB_LOGS_MAX_MESSAGE_CHARS),
    stack: "k".repeat(WEB_LOGS_MAX_STACK_CHARS),
    timestamp: "t".repeat(WEB_LOGS_MAX_TIMESTAMP_CHARS),
    route: "r".repeat(WEB_LOGS_MAX_ROUTE_CHARS),
    release: "v".repeat(WEB_LOGS_MAX_RELEASE_CHARS),
    userAgent: "u".repeat(WEB_LOGS_MAX_USER_AGENT_CHARS),
    requestId: "q".repeat(WEB_LOGS_MAX_REQUEST_ID_CHARS),
    source: "o".repeat(WEB_LOGS_MAX_SOURCE_CHARS),
    component: "c".repeat(WEB_LOGS_MAX_COMPONENT_CHARS),
})

describe("webLogBatchSchema shared caps", () => {
    it("accepts a maximal batch built from the shared caps", () => {
        const events = Array.from({ length: WEB_LOGS_MAX_EVENTS }, maximalEvent)
        expect(webLogBatchSchema.safeParse({ events }).success).toBe(true)
    })

    it("rejects one event over the batch cap", () => {
        const events = Array.from({ length: WEB_LOGS_MAX_EVENTS + 1 }, maximalEvent)
        expect(webLogBatchSchema.safeParse({ events }).success).toBe(false)
    })

    it("rejects a message one char over the cap", () => {
        const event = { ...maximalEvent(), message: "m".repeat(WEB_LOGS_MAX_MESSAGE_CHARS + 1) }
        expect(webLogBatchSchema.safeParse({ events: [event] }).success).toBe(false)
    })
})
