import { createHmac } from "node:crypto"

import express, { type NextFunction, type Request, type Response } from "express"
import request from "supertest"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
    LOGS_DAILY_EVENT_CAP,
    LOGS_MAX_EVENTS,
    LOGS_MAX_MESSAGE_CHARS,
    LOGS_MAX_STACK_CHARS,
} from "../lib/web-log-constants.js"

const ALLOWED_ORIGIN = "https://visual-ai.app"
const SALT = "pepper"
const VALID_TOKEN = "valid-session-token"

const envMock = vi.hoisted(() => ({
    NODE_ENV: "test" as string,
    QUEUE_PREFIX: "test",
    ALLOWED_ORIGINS: ["https://visual-ai.app"],
    AXIOM_DATASET_WEB: "web-dataset" as string | undefined,
    LOGS_IP_SALT: undefined as string | undefined,
}))
const webLogger = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn() }))
const createAxiomLoggerMock = vi.hoisted(() => vi.fn())
const serviceLog = vi.hoisted(() => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn() }))
const redisExec = vi.hoisted(() => vi.fn())
const shipping = vi.hoisted(() => ({ enabled: true }))

vi.mock("../config/env.js", () => ({ env: envMock }))
vi.mock("../config/redis.js", () => ({
    redisClient: {
        multi: () => {
            const chain = {
                incrby: vi.fn(() => chain),
                expire: vi.fn(() => chain),
                exec: redisExec,
            }
            return chain
        },
        call: vi.fn(),
    },
}))
vi.mock("../lib/logger.js", () => ({
    createAxiomLogger: (options: unknown) => {
        createAxiomLoggerMock(options)
        return webLogger
    },
    createLogger: () => serviceLog,
    get isWebShippingEnabled() {
        return shipping.enabled
    },
}))
// Stand-in for Clerk: a Bearer token marks the request authenticated, and so does a session
// cookie, so we can prove the route ignores cookie-only auth.
vi.mock("../middlewares/clerk.js", () => ({
    optionalAuth: (req: Request, _res: Response, next: NextFunction) => {
        const bearer = req.headers.authorization === `Bearer ${VALID_TOKEN}`
        const cookie = (req.headers.cookie ?? "").includes(`__session=${VALID_TOKEN}`)
        if (bearer) (req as any).auth = { userId: "user_bearer" }
        else if (cookie) (req as any).auth = { userId: "user_cookie" }
        next()
    },
}))

const { logsRouter } = await import("./logs.js")
const { resolveErrorStatus } = await import("../lib/errors.js")
// Captured before beforeEach clears mocks: the logger is built once, at import.
const webLoggerOptions = createAxiomLoggerMock.mock.calls[0]?.[0]

const app = express()
app.set("trust proxy", 1)
app.use("/logs", logsRouter)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    res.status(resolveErrorStatus(err)).json({
        error: err instanceof Error ? err.message : "Internal server error",
    })
})

let ipCounter = 0
/** Each test gets its own client IP so the module-level rate limiter never leaks between tests. */
function freshIp(): string {
    ipCounter += 1
    return `198.51.100.${ipCounter}`
}

function makeEvent(overrides: Record<string, unknown> = {}) {
    return {
        level: "error",
        scope: "api",
        message: "Something broke",
        timestamp: "2026-01-01T00:00:00.000Z",
        route: "/explore",
        release: "web-1",
        userAgent: "vitest",
        ...overrides,
    }
}

function post(options: { ip?: string; origin?: string | null } = {}) {
    const test = request(app)
        .post("/logs")
        .set("X-Forwarded-For", options.ip ?? freshIp())
    if (options.origin !== null) test.set("Origin", options.origin ?? ALLOWED_ORIGIN)
    return test
}

function postBatch(events: unknown[], options: Parameters<typeof post>[0] = {}) {
    return post(options).set("Content-Type", "application/json").send(JSON.stringify({ events }))
}

function lastRecord(level: "warn" | "error" = "error") {
    const calls = webLogger[level].mock.calls
    return calls[calls.length - 1] as [Record<string, unknown>, string]
}

beforeEach(() => {
    vi.clearAllMocks()
    envMock.LOGS_IP_SALT = undefined
    redisExec.mockResolvedValue([
        [null, 1],
        [null, 1],
    ])
})

describe("POST /logs accepted payloads", () => {
    it("accepts a JSON body with 204 and forwards the event", async () => {
        const res = await postBatch([makeEvent()])

        expect(res.status).toBe(204)
        expect(res.text).toBe("")
        expect(webLogger.error).toHaveBeenCalledTimes(1)
    })

    it("accepts a text/plain body (sendBeacon) with 204", async () => {
        const res = await post()
            .set("Content-Type", "text/plain;charset=UTF-8")
            .send(JSON.stringify({ events: [makeEvent({ level: "warn" })] }))

        expect(res.status).toBe(204)
        expect(webLogger.warn).toHaveBeenCalledTimes(1)
    })

    it("forwards through the web logger using the level label as the method", async () => {
        await postBatch([makeEvent({ level: "warn" }), makeEvent({ level: "error" })])

        expect(webLogger.warn).toHaveBeenCalledTimes(1)
        expect(webLogger.error).toHaveBeenCalledTimes(1)
    })

    it("builds the web logger for the web dataset with level labels and no API release", () => {
        expect(webLoggerOptions).toEqual({
            dataset: "web-dataset",
            service: "web",
            levelAsLabel: true,
            omitBaseRelease: true,
        })
    })

    it("accepts exactly the maximum number of events", async () => {
        const res = await postBatch(Array.from({ length: LOGS_MAX_EVENTS }, () => makeEvent()))

        expect(res.status).toBe(204)
        expect(webLogger.error).toHaveBeenCalledTimes(LOGS_MAX_EVENTS)
    })

    it("accepts a message and stack at exactly their caps", async () => {
        const res = await postBatch([
            makeEvent({
                message: "m".repeat(LOGS_MAX_MESSAGE_CHARS),
                stack: "s".repeat(LOGS_MAX_STACK_CHARS),
            }),
        ])

        expect(res.status).toBe(204)
    })
})

describe("POST /logs rejected payloads", () => {
    it("returns 400 for malformed JSON", async () => {
        const res = await post().set("Content-Type", "application/json").send("{not json")

        expect(res.status).toBe(400)
        expect(webLogger.error).not.toHaveBeenCalled()
    })

    it("returns 400 for malformed JSON sent as text/plain", async () => {
        const res = await post().set("Content-Type", "text/plain").send("{not json")

        expect(res.status).toBe(400)
    })

    it("returns 400 when the content type is not parsed as a string body", async () => {
        const res = await post().type("form").send("events=1")

        expect(res.status).toBe(400)
    })

    it.each([
        ["level info", [makeEvent({ level: "info" })]],
        ["level debug", [makeEvent({ level: "debug" })]],
        ["missing message", [{ ...makeEvent(), message: undefined }]],
        ["overlong message", [makeEvent({ message: "m".repeat(LOGS_MAX_MESSAGE_CHARS + 1) })]],
        ["overlong stack", [makeEvent({ stack: "s".repeat(LOGS_MAX_STACK_CHARS + 1) })]],
        ["empty batch", []],
    ])("returns 400 for an invalid schema (%s)", async (_label, events) => {
        const res = await postBatch(events)

        expect(res.status).toBe(400)
        expect(webLogger.warn).not.toHaveBeenCalled()
        expect(webLogger.error).not.toHaveBeenCalled()
    })

    it("returns 400 for a batch of more than the max events", async () => {
        const res = await postBatch(Array.from({ length: LOGS_MAX_EVENTS + 1 }, () => makeEvent()))

        expect(res.status).toBe(400)
    })

    it("returns 400 when the body is not an object with events", async () => {
        const res = await post().set("Content-Type", "application/json").send("[1,2]")

        expect(res.status).toBe(400)
    })

    it("returns 413 (not 500) for a body over the size limit", async () => {
        const res = await post()
            .set("Content-Type", "text/plain")
            .send("x".repeat(70 * 1024))

        expect(res.status).toBe(413)
    })

    it("returns 413 for an oversized application/json body too", async () => {
        const res = await post()
            .set("Content-Type", "application/json")
            .send(JSON.stringify({ events: [makeEvent({ meta: "x".repeat(70 * 1024) })] }))

        expect(res.status).toBe(413)
    })
})

describe("POST /logs origin check", () => {
    it("returns 403 when the Origin header is missing", async () => {
        const res = await postBatch([makeEvent()], { origin: null })

        expect(res.status).toBe(403)
        expect(webLogger.error).not.toHaveBeenCalled()
    })

    it("returns 403 for an origin that is not allowed", async () => {
        const res = await postBatch([makeEvent()], { origin: "https://evil.example" })

        expect(res.status).toBe(403)
        expect(webLogger.error).not.toHaveBeenCalled()
    })

    it("accepts a configured local origin", async () => {
        const res = await postBatch([makeEvent()], { origin: "http://localhost:3000" })

        expect(res.status).toBe(204)
    })
})

describe("POST /logs with web shipping disabled", () => {
    afterEach(() => {
        shipping.enabled = true
    })

    it("returns 204 without touching Redis or the web logger", async () => {
        shipping.enabled = false
        redisExec.mockClear()

        const res = await postBatch([makeEvent()])

        expect(res.status).toBe(204)
        expect(redisExec).not.toHaveBeenCalled()
        expect(webLogger.error).not.toHaveBeenCalled()
    })

    it("still rejects a disallowed origin with 403", async () => {
        shipping.enabled = false

        const res = await postBatch([makeEvent()], { origin: "https://evil.example" })

        expect(res.status).toBe(403)
    })
})

describe("POST /logs rate limit", () => {
    it("returns 429 once the per-IP limit trips, without affecting other IPs", async () => {
        const ip = freshIp()
        const statuses: number[] = []
        for (let i = 0; i < 31; i += 1) {
            statuses.push((await postBatch([makeEvent()], { ip })).status)
        }

        expect(statuses.slice(0, 30).every((status) => status === 204)).toBe(true)
        expect(statuses[30]).toBe(429)
        expect((await postBatch([makeEvent()])).status).toBe(204)
    })

    it("sets Retry-After on a limited response", async () => {
        const ip = freshIp()
        let last = await postBatch([makeEvent()], { ip })
        for (let i = 0; i < 30; i += 1) last = await postBatch([makeEvent()], { ip })

        expect(last.status).toBe(429)
        expect(last.headers["retry-after"]).toBeDefined()
    })
})

describe("POST /logs server-owned fields", () => {
    it("strips client-sent env, service, receivedAt, userId and ipHash", async () => {
        await postBatch([
            makeEvent({
                env: "evil-env",
                service: "evil-service",
                receivedAt: "1999-01-01T00:00:00.000Z",
                userId: "user_attacker",
                ipHash: "deadbeef",
                ingestReqId: "forged",
            }),
        ])

        const [record] = lastRecord()
        expect(record).not.toHaveProperty("env")
        expect(record).not.toHaveProperty("service")
        expect(record.userId).toBeUndefined()
        expect(record.ipHash).toBeUndefined()
        expect(record.receivedAt).not.toBe("1999-01-01T00:00:00.000Z")
        expect(Number.isNaN(Date.parse(String(record.receivedAt)))).toBe(false)
        expect(record.ingestReqId).not.toBe("forged")
    })

    it("keeps legitimate client fields", async () => {
        await postBatch([makeEvent({ requestId: "req-1", source: "fetch", component: "Card" })])

        expect(lastRecord()[0]).toMatchObject({
            scope: "api",
            route: "/explore",
            release: "web-1",
            userAgent: "vitest",
            timestamp: "2026-01-01T00:00:00.000Z",
            requestId: "req-1",
            source: "fetch",
            component: "Card",
        })
    })
})

describe("POST /logs userId", () => {
    it("attaches userId for a Bearer-authenticated request", async () => {
        await postBatch([makeEvent()]).set("Authorization", `Bearer ${VALID_TOKEN}`)

        expect(lastRecord()[0].userId).toBe("user_bearer")
    })

    it("does not attach userId for cookie-only authentication", async () => {
        await postBatch([makeEvent()]).set("Cookie", `__session=${VALID_TOKEN}`)

        expect(lastRecord()[0].userId).toBeUndefined()
    })

    it("does not attach userId for an invalid Bearer token", async () => {
        await postBatch([makeEvent()]).set("Authorization", "Bearer garbage")

        expect(lastRecord()[0].userId).toBeUndefined()
    })

    it("never takes userId from the body", async () => {
        await postBatch([makeEvent({ userId: "user_attacker" })])

        expect(lastRecord()[0].userId).toBeUndefined()
    })
})

describe("POST /logs ipHash", () => {
    it("includes a salted hash of the forwarded client IP when a salt is set", async () => {
        envMock.LOGS_IP_SALT = SALT
        const ip = freshIp()

        await postBatch([makeEvent()], { ip })

        const expected = createHmac("sha256", SALT).update(ip).digest("hex").slice(0, 16)
        expect(lastRecord()[0].ipHash).toBe(expected)
        expect(JSON.stringify(lastRecord())).not.toContain(ip)
    })

    it("omits the IP entirely without a salt", async () => {
        await postBatch([makeEvent()])

        expect(lastRecord()[0].ipHash).toBeUndefined()
    })

    it("produces different hashes for different salts", async () => {
        const ip = freshIp()
        envMock.LOGS_IP_SALT = "salt-a"
        await postBatch([makeEvent()], { ip })
        const first = lastRecord()[0].ipHash
        envMock.LOGS_IP_SALT = "salt-b"
        await postBatch([makeEvent()], { ip })

        expect(lastRecord()[0].ipHash).not.toBe(first)
    })
})

describe("POST /logs redaction", () => {
    const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJl"

    it("redacts emails, Bearer tokens and JWTs in the message", async () => {
        await postBatch([makeEvent({ message: `user a@b.com sent Bearer abc123 and ${JWT}` })])

        const [, message] = lastRecord()
        expect(message).toBe("user [email] sent Bearer [redacted] and [jwt]")
    })

    it("redacts nested meta values", async () => {
        await postBatch([
            makeEvent({
                meta: { user: { email: "a@b.com" }, headers: ["Bearer abc123"], jwt: JWT },
            }),
        ])

        expect(lastRecord()[0].meta).toEqual({
            user: { email: "[email]" },
            headers: ["Bearer [redacted]"],
            jwt: "[jwt]",
        })
    })

    it("redacts the stack", async () => {
        await postBatch([makeEvent({ stack: `Error: a@b.com\n at ${JWT}` })])

        expect(lastRecord()[0].stack).toBe("Error: [email]\n at [jwt]")
    })

    it("never emits the raw message in the record (only as the log message)", async () => {
        await postBatch([makeEvent({ message: "secret a@b.com" })])

        const [record] = lastRecord()
        expect(record).not.toHaveProperty("message")
        expect(record).not.toHaveProperty("level")
    })

    it("truncates oversized meta to a preview rather than rejecting the batch", async () => {
        const res = await postBatch([makeEvent({ meta: { blob: "x".repeat(10_000) } })])

        expect(res.status).toBe(204)
        expect(lastRecord()[0].meta).toMatchObject({ truncated: true })
    })
})

describe("POST /logs daily cap", () => {
    it("forwards events while under the cap", async () => {
        redisExec.mockResolvedValue([
            [null, LOGS_DAILY_EVENT_CAP],
            [null, 1],
        ])

        const res = await postBatch([makeEvent()])

        expect(res.status).toBe(204)
        expect(webLogger.error).toHaveBeenCalledTimes(1)
    })

    it("returns 204 and drops events over the cap", async () => {
        redisExec.mockResolvedValue([
            [null, LOGS_DAILY_EVENT_CAP + 1],
            [null, 1],
        ])

        const res = await postBatch([makeEvent()])

        expect(res.status).toBe(204)
        expect(webLogger.error).not.toHaveBeenCalled()
        expect(webLogger.warn).not.toHaveBeenCalled()
    })

    it("warns once when the cap is crossed, not on later dropped batches", async () => {
        redisExec
            .mockResolvedValueOnce([
                [null, LOGS_DAILY_EVENT_CAP + 1],
                [null, 1],
            ])
            .mockResolvedValueOnce([
                [null, LOGS_DAILY_EVENT_CAP + 2],
                [null, 1],
            ])
            .mockResolvedValueOnce([
                [null, LOGS_DAILY_EVENT_CAP + 3],
                [null, 1],
            ])

        await postBatch([makeEvent()])
        await postBatch([makeEvent()])
        await postBatch([makeEvent()])

        expect(serviceLog.warn).toHaveBeenCalledTimes(1)
    })

    it("fails open and logs the error when Redis fails", async () => {
        const failure = new Error("redis down")
        redisExec.mockRejectedValue(failure)

        const res = await postBatch([makeEvent()])

        expect(res.status).toBe(204)
        expect(webLogger.error).toHaveBeenCalledTimes(1)
        expect(serviceLog.error).toHaveBeenCalledWith(
            expect.objectContaining({ err: failure }),
            expect.stringContaining("fail open"),
        )
    })

    it("fails open on an unexpected Redis reply shape", async () => {
        redisExec.mockResolvedValue(null)

        const res = await postBatch([makeEvent()])

        expect(res.status).toBe(204)
        expect(webLogger.error).toHaveBeenCalledTimes(1)
        expect(serviceLog.error).toHaveBeenCalled()
    })
})
