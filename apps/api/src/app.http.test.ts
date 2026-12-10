import request from "supertest"
import { validate as isUuid, v4 as uuidv4 } from "uuid"
import { beforeEach, describe, expect, it, vi } from "vitest"

const ALLOWED_ORIGIN = "https://visual-ai.app"
const PINO_WARN_LEVEL = 40
const logLines = vi.hoisted(() => [] as string[])

vi.mock("cloudinary", () => ({ v2: { config: vi.fn() } }))
vi.mock("./config/mongo.js", () => ({ connectDB: vi.fn() }))
vi.mock("./config/env.js", () => ({
    env: {
        ALLOWED_ORIGINS: ["https://visual-ai.app"],
        CLOUDINARY_CLOUD_NAME: "c",
        CLOUDINARY_API_KEY: "k",
        CLOUDINARY_API_SECRET: "s",
    },
}))
vi.mock("./lib/logger.js", async () => {
    const pino = (await import("pino")).default
    const logger = pino({ level: "info" }, { write: (line: string) => void logLines.push(line) })
    return { logger, createLogger: () => logger }
})
vi.mock("./services/flag-service.js", () => ({ seedFlags: vi.fn() }))
vi.mock("./services/periodic-health-check-service.js", () => ({
    periodicHealthCheckService: { startPeriodicHealthCheck: vi.fn() },
}))
vi.mock("./utils/cronJobs.js", () => ({}))
vi.mock("./webhook/index.js", async () => ({ webhookRouter: (await import("express")).Router() }))
vi.mock("./payments/webhookRouter.js", async () => ({
    paymentsWebhookRouter: (await import("express")).Router(),
}))
vi.mock("./routes/healthcheck.js", async () => ({
    healthCheckRoute: (await import("express")).Router(),
}))
vi.mock("./routes/logs.js", async () => {
    const { Router } = await import("express")
    const logsRouter = Router()
    logsRouter.post("/", (_req, res) => void res.status(204).end())
    return { logsRouter }
})
vi.mock("./routes/index.js", async () => {
    const { Router } = await import("express")
    const router = Router()
    router.get("/ip", (req, res) => void res.json({ ip: req.ip }))
    router.post("/echo", (req, res) => void res.json(req.body))
    router.get("/boom", () => {
        throw new Error("kaboom")
    })
    return { router }
})

const { app } = await import("./app.js")

beforeEach(() => {
    logLines.length = 0
})

describe("X-Request-Id", () => {
    it("generates a UUID and echoes it on a normal response", async () => {
        const res = await request(app).get("/ip")

        expect(isUuid(res.headers["x-request-id"])).toBe(true)
    })

    it("echoes an id on error responses and unmatched routes", async () => {
        const boom = await request(app).get("/boom")
        const missing = await request(app).get("/nope")

        expect(boom.status).toBe(500)
        expect(isUuid(boom.headers["x-request-id"])).toBe(true)
        expect(isUuid(missing.headers["x-request-id"])).toBe(true)
    })

    it("echoes an id on the /logs path as well", async () => {
        const res = await request(app).post("/logs")

        expect(isUuid(res.headers["x-request-id"])).toBe(true)
    })

    it("reuses a valid client UUID", async () => {
        const id = uuidv4()

        const res = await request(app).get("/ip").set("X-Request-Id", id)

        expect(res.headers["x-request-id"]).toBe(id)
    })

    it.each([
        ["not a uuid", "not-a-uuid"],
        ["overlong", `${uuidv4()}-extra`],
        ["very long", "a".repeat(500)],
        ["uuid with trailing junk", `${uuidv4()} x`],
        ["unicode junk", "ééééééééééééééééééééééééééééééééééééé"],
        ["empty", ""],
    ])("replaces an invalid client id (%s)", async (_label, bad) => {
        const res = await request(app).get("/ip").set("X-Request-Id", bad)

        const echoed = res.headers["x-request-id"]
        expect(echoed).not.toBe(bad)
        expect(isUuid(echoed)).toBe(true)
    })

    it("replaces an id sent as a duplicated header", async () => {
        const id = uuidv4()

        const res = await request(app).get("/ip").set("X-Request-Id", `${id}, ${uuidv4()}`)

        expect(res.headers["x-request-id"]).not.toContain(",")
        expect(isUuid(res.headers["x-request-id"])).toBe(true)
    })

    it("includes the same reqId in the error handler log line", async () => {
        const res = await request(app).get("/boom")

        const errorLine = logLines
            .map((line) => JSON.parse(line) as Record<string, unknown>)
            .find((line) => line.level === 50)
        expect(errorLine?.reqId).toBe(res.headers["x-request-id"])
    })
})

describe("CORS and request id", () => {
    it("exposes X-Request-Id to allowed browser origins", async () => {
        const res = await request(app).get("/ip").set("Origin", ALLOWED_ORIGIN)

        expect(res.headers["access-control-expose-headers"]).toMatch(/x-request-id/i)
        expect(res.headers["access-control-allow-origin"]).toBe(ALLOWED_ORIGIN)
    })

    it("allows X-Request-Id in the preflight", async () => {
        const res = await request(app)
            .options("/logs")
            .set("Origin", ALLOWED_ORIGIN)
            .set("Access-Control-Request-Method", "POST")
            .set("Access-Control-Request-Headers", "content-type,x-request-id")

        expect(res.status).toBeLessThan(300)
        expect(res.headers["access-control-allow-headers"]).toMatch(/x-request-id/i)
    })
})

describe("disallowed origins", () => {
    const BAD_ORIGIN = "https://evil.example"

    it.each([
        ["a normal route", "get", "/ip"],
        ["/logs", "post", "/logs"],
    ] as const)("returns 403 with X-Request-Id on %s", async (_label, method, path) => {
        const res = await request(app)[method](path).set("Origin", BAD_ORIGIN)

        expect(res.status).toBe(403)
        expect(isUuid(res.headers["x-request-id"])).toBe(true)
        expect(res.headers["access-control-allow-origin"]).toBeUndefined()
    })

    // A rejected origin is a client error, so it logs at warn (pino level 40), not error.
    it("logs the rejection at warn with the request id and a numeric statusCode", async () => {
        const res = await request(app).get("/ip").set("Origin", BAD_ORIGIN)

        const line = logLines
            .map((l) => JSON.parse(l) as Record<string, unknown>)
            .find((l) => l.level === PINO_WARN_LEVEL)
        expect(line?.reqId).toBe(res.headers["x-request-id"])
        expect(line?.statusCode).toBe(403)
    })

    it("puts X-Request-Id on a preflight", async () => {
        const res = await request(app)
            .options("/logs")
            .set("Origin", ALLOWED_ORIGIN)
            .set("Access-Control-Request-Method", "POST")

        expect(isUuid(res.headers["x-request-id"])).toBe(true)
    })

    it("puts X-Request-Id on a rejected preflight", async () => {
        const res = await request(app)
            .options("/logs")
            .set("Origin", BAD_ORIGIN)
            .set("Access-Control-Request-Method", "POST")

        expect(res.status).toBe(403)
        expect(isUuid(res.headers["x-request-id"])).toBe(true)
    })
})

describe("not found and access-log fields", () => {
    it("returns the 404 JSON body for an unmatched route", async () => {
        const res = await request(app).get("/definitely-missing")

        expect(res.status).toBe(404)
        expect(res.body).toEqual({ message: "404 - Not Found" })
    })

    it("adds a numeric statusCode to the access log line", async () => {
        await request(app).get("/definitely-missing")

        const line = logLines
            .map((l) => JSON.parse(l) as Record<string, unknown>)
            .find((l) => typeof l.msg === "string" && l.msg.includes("/definitely-missing"))
        expect(line?.statusCode).toBe(404)
    })

    it("includes statusCode on the catch-all error log", async () => {
        await request(app).get("/boom")

        const line = logLines
            .map((l) => JSON.parse(l) as Record<string, unknown>)
            .find((l) => l.level === 50)
        expect(line?.statusCode).toBe(500)
    })
})

describe("trust proxy", () => {
    it("is exactly one hop (never true)", () => {
        expect(app.get("trust proxy")).toBe(1)
    })

    it("derives req.ip from X-Forwarded-For", async () => {
        const res = await request(app).get("/ip").set("X-Forwarded-For", "203.0.113.7")

        expect(res.body.ip).toBe("203.0.113.7")
    })

    it("trusts only the last hop, ignoring a client-forged earlier entry", async () => {
        const res = await request(app)
            .get("/ip")
            .set("X-Forwarded-For", "6.6.6.6, 203.0.113.7")

        expect(res.body.ip).toBe("203.0.113.7")
    })
})

describe("catch-all error handler status mapping", () => {
    it("returns 413 for a body over the global JSON limit", async () => {
        const res = await request(app)
            .post("/echo")
            .set("Content-Type", "application/json")
            .send(JSON.stringify({ data: "x".repeat(200 * 1024) }))

        expect(res.status).toBe(413)
    })

    it("returns 400 for malformed JSON", async () => {
        const res = await request(app)
            .post("/echo")
            .set("Content-Type", "application/json")
            .send("{not json")

        expect(res.status).toBe(400)
    })
})
