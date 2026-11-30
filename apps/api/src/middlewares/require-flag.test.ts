import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
    resolveFlagsForUser: vi.fn(),
    logger: { error: vi.fn() },
}))

vi.mock("../services/flag-service.js", () => ({ resolveFlagsForUser: mocks.resolveFlagsForUser }))
vi.mock("../lib/logger.js", () => ({ createLogger: () => mocks.logger }))

const { requireFlag, requireAnyFlag } = await import("./require-flag.js")

function run(middleware: (...args: never[]) => Promise<void>, userId: string | undefined) {
    const res = {
        statusCode: 0,
        body: undefined as unknown,
        status(code: number) {
            this.statusCode = code
            return this
        },
        json(data: unknown) {
            this.body = data
            return this
        },
    }
    const next = vi.fn()
    return middleware({ auth: { userId } } as never, res as never, next as never).then(() => ({
        res,
        next,
    }))
}

const states = (on: string[]) =>
    Object.fromEntries(
        ["song", "music", "speech", "video", "autocaption"].map((k) => [k, on.includes(k)]),
    )

beforeEach(() => vi.clearAllMocks())

describe("requireFlag", () => {
    it("calls next when the flag is ON", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(states(["song"]))
        const { res, next } = await run(requireFlag("song"), "user_1")
        expect(next).toHaveBeenCalledTimes(1)
        expect(res.statusCode).toBe(0)
    })

    it("returns 404 when the flag is OFF", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(states([]))
        const { res, next } = await run(requireFlag("song"), "user_1")
        expect(next).not.toHaveBeenCalled()
        expect(res.statusCode).toBe(404)
        expect(res.body).toEqual({ message: "404 - Not Found" })
    })

    it("resolves flags for the verified session user", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(states(["song"]))
        await run(requireFlag("song"), "user_7")
        expect(mocks.resolveFlagsForUser).toHaveBeenCalledWith("user_7")
    })

    it("grants no bypass to admins: an OFF flag stays 404", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(states([]))
        const { res } = await run(requireFlag("video"), "admin_1")
        expect(res.statusCode).toBe(404)
    })

    it("fails closed with 404 and logs when the lookup throws", async () => {
        mocks.resolveFlagsForUser.mockRejectedValue(new Error("boom"))
        const { res, next } = await run(requireFlag("song"), "user_1")
        expect(next).not.toHaveBeenCalled()
        expect(res.statusCode).toBe(404)
        expect(mocks.logger.error).toHaveBeenCalled()
    })
})

describe("requireAnyFlag", () => {
    it("passes when at least one flag is ON", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(states(["autocaption"]))
        const { next } = await run(requireAnyFlag(["video", "autocaption"]), "user_1")
        expect(next).toHaveBeenCalledTimes(1)
    })

    it("404s when every flag is OFF", async () => {
        mocks.resolveFlagsForUser.mockResolvedValue(states([]))
        const { res } = await run(requireAnyFlag(["video", "autocaption"]), "user_1")
        expect(res.statusCode).toBe(404)
    })
})
