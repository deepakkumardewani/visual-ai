import { describe, expect, it, vi } from "vitest"

const connectDB = vi.fn()
const seedFlags = vi.fn()
const startPeriodicHealthCheck = vi.fn()
const cloudinaryConfig = vi.fn()
const logger = { error: vi.fn(), info: vi.fn() }

const webhookRouter = Object.assign(
    vi.fn((_req: unknown, _res: unknown, next: () => void) => next()),
    {
        use: vi.fn(),
    },
)
const healthCheckRoute = Object.assign(
    vi.fn((_req: unknown, _res: unknown, next: () => void) => next()),
    {
        use: vi.fn(),
    },
)
const router = Object.assign(
    vi.fn((_req: unknown, _res: unknown, next: () => void) => next()),
    {
        use: vi.fn(),
    },
)

const corsCapture = vi.hoisted(() => ({ options: undefined as any }))
const pinoCapture = vi.hoisted(() => ({ options: undefined as any }))

vi.mock("cloudinary", () => ({
    v2: { config: cloudinaryConfig },
}))

vi.mock("cors", () => ({
    default: (options: any) => {
        corsCapture.options = options
        const corsMiddleware = (_req: unknown, _res: unknown, next: () => void) => next()
        return corsMiddleware
    },
}))

vi.mock("pino-http", () => ({
    default: (options: any) => {
        pinoCapture.options = options
        return (_req: unknown, _res: unknown, next: () => void) => next()
    },
}))

vi.mock("./config/mongo.js", () => ({ connectDB }))

vi.mock("./config/env.js", () => ({
    env: {
        ALLOWED_ORIGINS: ["https://visual-ai.app"],
        CLOUDINARY_CLOUD_NAME: "demo-cloud",
        CLOUDINARY_API_KEY: "key",
        CLOUDINARY_API_SECRET: "secret",
    },
}))

vi.mock("./lib/errors.js", async () => {
    const actual = await vi.importActual<typeof import("./lib/errors.js")>("./lib/errors.js")
    return actual
})

vi.mock("./lib/logger.js", () => ({ logger, createLogger: () => logger }))
const logsRouter = Object.assign(
    vi.fn((_req: unknown, _res: unknown, next: () => void) => next()),
    { use: vi.fn() },
)
vi.mock("./routes/logs.js", () => ({ logsRouter }))

vi.mock("./services/flag-service.js", () => ({ seedFlags }))

vi.mock("./routes/healthcheck.js", () => ({ healthCheckRoute }))

vi.mock("./routes/index.js", () => ({ router }))

vi.mock("./services/periodic-health-check-service.js", () => ({
    periodicHealthCheckService: { startPeriodicHealthCheck },
}))

vi.mock("./utils/cronJobs.js", () => ({}))

vi.mock("./webhook/index.js", () => ({ webhookRouter }))

const paymentsWebhookRouter = Object.assign(
    vi.fn((_req: unknown, _res: unknown, next: () => void) => next()),
    { use: vi.fn() },
)

vi.mock("./payments/webhookRouter.js", () => ({ paymentsWebhookRouter }))

const { app } = await import("./app.js")
const reqLog = { error: vi.fn(), warn: vi.fn() }
const { HttpError } = await import("./lib/errors.js")

function errorHandlers() {
    return app._router.stack.filter(
        (layer: { handle?: { length: number } }) => layer.handle?.length === 4,
    )
}

describe("app", () => {
    it("creates an Express application", () => {
        expect(app).toBeDefined()
        expect(typeof app.use).toBe("function")
        expect(typeof app.listen).toBe("function")
    })

    it("connects to Mongo and starts the periodic health check at import", () => {
        expect(connectDB).toHaveBeenCalledTimes(1)
        expect(seedFlags).toHaveBeenCalledTimes(1)
        expect(startPeriodicHealthCheck).toHaveBeenCalledTimes(1)
    })

    it("configures Cloudinary from env", () => {
        expect(cloudinaryConfig).toHaveBeenCalledWith({
            cloud_name: "demo-cloud",
            api_key: "key",
            api_secret: "secret",
            secure: true,
        })
    })

    it("mounts /logs before the global body parsers", () => {
        const layers = app._router.stack as Array<{ name?: string; handle: unknown }>
        const logsIndex = layers.findIndex((layer) => layer.handle === logsRouter)
        const jsonIndex = layers.findIndex((layer) => layer.name === "jsonParser")
        expect(logsIndex).toBeGreaterThan(-1)
        expect(logsIndex).toBeLessThan(jsonIndex)
    })

    it("mounts webhook, health, and application routers", () => {
        const handles = app._router.stack.map((layer: { handle: unknown }) => layer.handle)
        expect(handles).toContain(webhookRouter)
        expect(handles).toContain(paymentsWebhookRouter)
        expect(handles).toContain(healthCheckRoute)
        expect(handles).toContain(router)
        expect(router.use).toHaveBeenCalled()
    })

    it("registers body-parsing and cookie middleware", () => {
        const names = app._router.stack.map((layer: { name?: string }) => layer.name)
        expect(names).toContain("jsonParser")
        expect(names).toContain("urlencodedParser")
        expect(names).toContain("cookieParser")
        expect(names).toContain("corsMiddleware")
    })

    it("maps HttpError to the error status and message", () => {
        const handler = errorHandlers().at(-1).handle
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() }
        const req = { method: "GET", url: "/fail", log: reqLog }

        handler(new HttpError(403, "nope"), req, res, vi.fn())

        expect(res.status).toHaveBeenCalledWith(403)
        expect(res.json).toHaveBeenCalledWith({ error: "nope" })
        // 4xx is client noise, so it logs at warn; only 5xx is an error.
        expect(reqLog.warn).toHaveBeenCalledTimes(1)
        expect(reqLog.error).not.toHaveBeenCalled()
        expect(logger.error).not.toHaveBeenCalled()
    })

    it("maps unknown errors to 500", () => {
        const handler = errorHandlers().at(-1).handle
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() }
        const req = { method: "POST", url: "/boom", log: reqLog }

        handler(new Error("kaboom"), req, res, vi.fn())

        expect(res.status).toHaveBeenCalledWith(500)
        expect(res.json).toHaveBeenCalledWith({ error: "kaboom" })
    })

    it("uses a fallback message when the thrown value is not an Error", () => {
        const handler = errorHandlers().at(-1).handle
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() }
        const req = { method: "GET", url: "/weird", log: reqLog }

        handler("string-error", req, res, vi.fn())

        expect(res.status).toHaveBeenCalledWith(500)
        expect(res.json).toHaveBeenCalledWith({ error: "Internal server error" })
    })

    it("allows missing, local, and configured CORS origins", () => {
        const origin = corsCapture.options.origin
        const allow = vi.fn()
        origin(undefined, allow)
        origin("http://localhost:3000", allow)
        origin("https://visual-ai.app", allow)
        expect(allow).toHaveBeenCalledWith(null, undefined)
        expect(allow).toHaveBeenCalledWith(null, "http://localhost:3000")
        expect(allow).toHaveBeenCalledWith(null, "https://visual-ai.app")
    })

    it("rejects unknown CORS origins", () => {
        const deny = vi.fn()
        corsCapture.options.origin("https://evil.example", deny)
        expect(deny).toHaveBeenCalledWith(expect.any(Error))
        expect(deny.mock.calls[0][0].message).toBe("Not allowed by CORS")
    })

    it("exempts /email/* from the CORS origin check but keeps it elsewhere", () => {
        const corsLayer = app._router.stack.find(
            (layer: { name?: string }) => layer.name === "corsMiddleware",
        )
        const matches = (path: string) => corsLayer.regexp.test(path)
        expect(matches("/email/unsubscribe")).toBe(false)
        expect(matches("/email")).toBe(false)
        expect(matches("/users")).toBe(true)
        expect(matches("/emails")).toBe(true)
        expect(matches("/")).toBe(true)
    })

    it("skips HTTP access logs for health, progress, and generate paths", () => {
        const ignore = pinoCapture.options.autoLogging.ignore
        expect(ignore({ url: "/health" })).toBe(true)
        expect(ignore({ url: "/progress?jobId=1" })).toBe(true)
        expect(ignore({ url: "/generate/image" })).toBe(true)
        expect(ignore({ url: "/logs" })).toBe(true)
        expect(ignore({ url: "/users" })).toBe(false)
        expect(ignore({})).toBe(false)
    })

    it("formats pino success/error lines and drops req/res serializers", () => {
        const req = { method: "GET", url: "/missing" }
        const res = { statusCode: 404 }
        expect(pinoCapture.options.customSuccessMessage(req, res)).toBe("GET /missing 404")
        expect(pinoCapture.options.customErrorMessage(req, { statusCode: 500 })).toBe(
            "GET /missing 500",
        )
        expect(pinoCapture.options.serializers.req()).toBeUndefined()
        expect(pinoCapture.options.serializers.res()).toBeUndefined()
        const idRes = { setHeader: vi.fn() }
        const id = pinoCapture.options.genReqId({ headers: {} }, idRes)
        expect(typeof id).toBe("string")
        expect(idRes.setHeader).toHaveBeenCalledWith("X-Request-Id", id)
    })

    it("adds origin to access logs when the client sends Origin", () => {
        const props = pinoCapture.options.customProps({
            headers: { origin: "https://visual-ai.localhost" },
        } as any)
        expect(props).toEqual({ origin: "https://visual-ai.localhost" })
        expect(pinoCapture.options.customProps({ headers: {} } as any)).toEqual({})
    })
})
