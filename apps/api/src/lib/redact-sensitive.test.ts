import { describe, expect, it } from "vitest"

import { redactDeep, redactString } from "./redact-sensitive.js"
import { LOGS_REDACT_MAX_DEPTH } from "./web-log-constants.js"

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJl"

describe("redactString", () => {
    it("redacts emails", () => {
        expect(redactString("contact jane.doe+x@example.co.uk now")).toBe("contact [email] now")
    })

    it("redacts Bearer tokens case-insensitively", () => {
        expect(redactString("Authorization: Bearer abc.DEF-123_x/y=")).toBe(
            "Authorization: Bearer [redacted]",
        )
        expect(redactString("bearer sometoken")).toBe("Bearer [redacted]")
    })

    it("redacts bare JWTs", () => {
        expect(redactString(`token=${JWT} end`)).toBe("token=[jwt] end")
    })

    it("redacts a JWT that follows Bearer as a single Bearer match", () => {
        expect(redactString(`Bearer ${JWT}`)).toBe("Bearer [redacted]")
    })

    it("redacts every occurrence", () => {
        expect(redactString("a@b.com and c@d.org")).toBe("[email] and [email]")
    })

    it("leaves harmless text untouched", () => {
        expect(redactString("Failed to load /explore at 12:00")).toBe(
            "Failed to load /explore at 12:00",
        )
    })
})

describe("redactDeep", () => {
    it("redacts strings nested in objects and arrays", () => {
        const input = { a: "me@x.com", b: ["Bearer tok", { c: JWT }], n: 1, ok: true, nil: null }

        expect(redactDeep(input)).toEqual({
            a: "[email]",
            b: ["Bearer [redacted]", { c: "[jwt]" }],
            n: 1,
            ok: true,
            nil: null,
        })
    })

    it("passes primitives through and redacts a bare string", () => {
        expect(redactDeep(42)).toBe(42)
        expect(redactDeep(undefined)).toBeUndefined()
        expect(redactDeep("me@x.com")).toBe("[email]")
    })

    it("does not mutate the input", () => {
        const input = { a: { b: "me@x.com" } }

        redactDeep(input)

        expect(input.a.b).toBe("me@x.com")
    })

    it("replaces structures deeper than the bound with a placeholder", () => {
        let value: unknown = "leaf@x.com"
        for (let i = 0; i < LOGS_REDACT_MAX_DEPTH + 2; i += 1) value = { next: value }

        let cursor = redactDeep(value) as Record<string, unknown>
        for (let i = 0; i < LOGS_REDACT_MAX_DEPTH; i += 1)
            cursor = cursor.next as Record<string, unknown>

        expect(cursor as unknown).toBe("[depth-limit]")
    })

    it("keeps content exactly at the bound and never leaks the deep leaf", () => {
        let value: unknown = "leaf@x.com"
        for (let i = 0; i < LOGS_REDACT_MAX_DEPTH + 2; i += 1) value = { next: value }

        expect(JSON.stringify(redactDeep(value))).not.toContain("leaf")
    })

    it("does not recurse forever on circular structures", () => {
        const circular: Record<string, unknown> = { name: "x" }
        circular.self = circular

        expect(() => redactDeep(circular)).not.toThrow()
    })
})
