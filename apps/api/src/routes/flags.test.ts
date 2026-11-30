import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
    resolveFlagsForUser: vi.fn(),
    listAdminFlags: vi.fn(),
    setFlagEnabled: vi.fn(),
    env: { ADMIN_USER_IDS: ["admin_1"] as string[] },
    optionalAuth: vi.fn((_req: unknown, _res: unknown, next: () => void) => next()),
    requireAuth: vi.fn((_req: unknown, _res: unknown, next: () => void) => next()),
}))

vi.mock("../config/env.js", () => ({ env: mocks.env }))
vi.mock("../middlewares/clerk.js", () => ({
    optionalAuth: mocks.optionalAuth,
    requireAuth: mocks.requireAuth,
}))
// The real limiter builds a Redis store when env.NODE_ENV is not "test" (env is mocked here),
// which hangs on CI where no Redis runs.
vi.mock("../middlewares/rate-limit.js", () => ({
    flagsAdminRateLimiter: (_req: unknown, _res: unknown, next: () => void) => next(),
}))
vi.mock("../lib/logger.js", () => ({ createLogger: () => ({ info: vi.fn(), error: vi.fn() }) }))
vi.mock("../services/flag-service.js", () => ({
    resolveFlagsForUser: mocks.resolveFlagsForUser,
    listAdminFlags: mocks.listAdminFlags,
    setFlagEnabled: mocks.setFlagEnabled,
}))

const { flagRoutes } = await import("./flags.js")

type Layer = {
    route?: { path: string; methods: Record<string, boolean>; stack: { handle: Function }[] }
}

function handlersFor(method: string, path: string) {
    const layer = (flagRoutes.stack as Layer[]).find(
        (l) => l.route?.path === path && l.route.methods[method],
    )
    if (!layer?.route) throw new Error(`no route ${method} ${path}`)
    return layer.route.stack.map((s) => s.handle)
}

function mockRes() {
    return {
        statusCode: 0,
        body: undefined as unknown,
        headers: {} as Record<string, string>,
        setHeader(name: string, value: string) {
            this.headers[name] = value
        },
        status(code: number) {
            this.statusCode = code
            return this
        },
        json(data: unknown) {
            this.body = data
            return this
        },
    }
}

/** Runs the whole chain like Express: a handler that does not call next stops it. */
async function call(method: string, path: string, req: Record<string, unknown>) {
    const res = mockRes()
    const errors: unknown[] = []
    for (const handler of handlersFor(method, path)) {
        let advanced = false
        let settled: () => void = () => {}
        const done = new Promise<void>((resolve) => (settled = resolve))
        const next = (err?: unknown) => {
            if (err) errors.push(err)
            advanced = !err
            settled()
        }
        const result = handler(req, res, next)
        await Promise.race([
            Promise.resolve(result).then(() => new Promise((r) => setTimeout(r, 0))),
            done,
        ])
        if (!advanced) break
    }
    return { res, errors }
}

const FLAGS = { song: true, video: false }

beforeEach(() => {
    vi.clearAllMocks()
    mocks.env.ADMIN_USER_IDS = ["admin_1"]
})

describe("GET /flags", () => {
    it("returns enabled state for an anonymous visitor, uncacheable", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(FLAGS)
        const { res } = await call("get", "/flags", { auth: { userId: null } })
        expect(res.statusCode).toBe(200)
        expect(res.body).toEqual({ flags: FLAGS })
        expect(res.headers["Cache-Control"]).toBe("no-store")
        expect(mocks.resolveFlagsForUser).toHaveBeenCalledWith(undefined)
        expect(mocks.requireAuth).not.toHaveBeenCalled()
    })

    it("passes the authenticated user id so the e2e user is resolved", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(FLAGS)
        await call("get", "/flags", { auth: { userId: "e2e_1" } })
        expect(mocks.resolveFlagsForUser).toHaveBeenCalledWith("e2e_1")
    })
})

describe("admin flag endpoints", () => {
    it("GET /admin/flags returns 403 for a non-admin", async () => {
        const { res } = await call("get", "/admin/flags", { auth: { userId: "user_9" } })
        expect(res.statusCode).toBe(403)
        expect(mocks.listAdminFlags).not.toHaveBeenCalled()
    })

    it("PATCH /admin/flags/:key returns 403 for a non-admin", async () => {
        const { res } = await call("patch", "/admin/flags/:key", {
            auth: { userId: "user_9" },
            params: { key: "song" },
            body: { enabled: true },
        })
        expect(res.statusCode).toBe(403)
        expect(mocks.setFlagEnabled).not.toHaveBeenCalled()
    })

    it("GET /admin/flags lists flags for an admin", async () => {
        mocks.listAdminFlags.mockResolvedValue([{ key: "song" }])
        const { res } = await call("get", "/admin/flags", { auth: { userId: "admin_1" } })
        expect(res.statusCode).toBe(200)
        expect(res.body).toEqual({ flags: [{ key: "song" }] })
    })

    it("PATCH toggles a flag as the admin", async () => {
        mocks.setFlagEnabled.mockResolvedValue({ key: "song", enabled: true })
        const { res } = await call("patch", "/admin/flags/:key", {
            auth: { userId: "admin_1" },
            params: { key: "song" },
            body: { enabled: true },
        })
        expect(res.statusCode).toBe(200)
        expect(res.body).toEqual({ flag: { key: "song", enabled: true } })
        expect(mocks.setFlagEnabled).toHaveBeenCalledWith("song", true, "admin_1")
    })

    it("PATCH rejects a body without a boolean enabled", async () => {
        const { errors } = await call("patch", "/admin/flags/:key", {
            auth: { userId: "admin_1" },
            params: { key: "song" },
            body: { enabled: "yes" },
        })
        expect(errors[0]).toMatchObject({ statusCode: 400 })
        expect(mocks.setFlagEnabled).not.toHaveBeenCalled()
    })
})
