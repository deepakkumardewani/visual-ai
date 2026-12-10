import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const listen = vi.fn((port: number, cb?: () => void) => {
    cb?.()
    return { close: vi.fn() }
})
const use = vi.fn()
const closeWorker = vi.fn().mockResolvedValue(undefined)
const quit = vi.fn().mockResolvedValue("OK")
const startGenerationWorker = vi.fn(() => ({ close: closeWorker }))
const logger = { error: vi.fn(), info: vi.fn() }
const closeLogTransports = vi.fn().mockResolvedValue(undefined)
const STATUS_MESSAGE = "Remote logging disabled (test)"

vi.mock("./app.js", () => ({
    app: { use, listen },
}))

vi.mock("./config/env.js", () => ({
    env: { APP_PORT: 9090, APP_SERVER: "http://api.test" },
}))

vi.mock("./config/redis.js", () => ({
    redisClient: { quit },
}))

vi.mock("./lib/errors.js", async () => {
    const actual = await vi.importActual<typeof import("./lib/errors.js")>("./lib/errors.js")
    return actual
})

vi.mock("./lib/logger.js", () => ({
    logger,
    closeLogTransports,
    remoteLoggingStatusMessage: STATUS_MESSAGE,
}))

vi.mock("./queue/generation-worker.js", () => ({
    startGenerationWorker,
}))

describe("API bootstrap", () => {
    const processOn = process.on.bind(process)
    const listeners: Record<string, Array<(...args: unknown[]) => unknown>> = {}

    beforeEach(() => {
        vi.resetModules()
        vi.clearAllMocks()
        listeners.SIGTERM = []
        listeners.SIGINT = []
        vi.spyOn(process, "on").mockImplementation(((
            event: string,
            handler: (...args: unknown[]) => unknown,
        ) => {
            if (event === "SIGTERM" || event === "SIGINT") {
                listeners[event].push(handler)
                return process
            }
            return processOn(event as NodeJS.Signals, handler as () => void)
        }) as typeof process.on)
        vi.spyOn(process, "exit").mockImplementation((() => undefined) as typeof process.exit)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it("starts the generation worker and listens without importing a live app server", async () => {
        await import("./index.js")

        expect(startGenerationWorker).toHaveBeenCalledTimes(1)
        expect(listen).toHaveBeenCalledWith(9090, expect.any(Function))
        expect(logger.info).toHaveBeenCalledWith(
            "API listening on port 9090 (http://api.test:9090)",
        )
        expect(logger.info).toHaveBeenCalledWith(STATUS_MESSAGE)
    })

    it("does not register its own error or 404 handlers (app.ts owns them)", async () => {
        await import("./index.js")

        expect(use).not.toHaveBeenCalled()
    })

    it("closes the worker and Redis on SIGTERM", async () => {
        await import("./index.js")

        listeners.SIGTERM[0]()

        await vi.waitFor(() => {
            expect(closeWorker).toHaveBeenCalledTimes(1)
            expect(quit).toHaveBeenCalledTimes(1)
            expect(closeLogTransports).toHaveBeenCalledTimes(1)
            expect(process.exit).toHaveBeenCalledWith(0)
        })
        expect(logger.info).toHaveBeenCalledWith("SIGTERM signal received")
    })

    it("closes the worker and Redis on SIGINT", async () => {
        await import("./index.js")

        listeners.SIGINT[0]()

        await vi.waitFor(() => {
            expect(closeWorker).toHaveBeenCalledTimes(1)
            expect(quit).toHaveBeenCalledTimes(1)
            expect(closeLogTransports).toHaveBeenCalledTimes(1)
            expect(process.exit).toHaveBeenCalledWith(0)
        })
        expect(logger.info).toHaveBeenCalledWith("SIGINT signal received")
    })

    it("flushes log transports last, after the worker and Redis have closed", async () => {
        const order: string[] = []
        closeWorker.mockImplementationOnce(async () => void order.push("worker"))
        quit.mockImplementationOnce(async () => void order.push("redis"))
        closeLogTransports.mockImplementationOnce(async () => void order.push("transports"))
        await import("./index.js")

        listeners.SIGTERM[0]()

        await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0))
        expect(order).toEqual(["worker", "redis", "transports"])
    })

    it("still flushes log transports when closing the worker fails", async () => {
        closeWorker.mockRejectedValueOnce(new Error("worker stuck"))
        await import("./index.js")

        listeners.SIGTERM[0]()

        await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(1))
        expect(closeLogTransports).toHaveBeenCalledTimes(1)
    })

    it("does not register extra signal handlers beyond SIGTERM and SIGINT", async () => {
        await import("./index.js")

        expect(listeners.SIGTERM).toHaveLength(1)
        expect(listeners.SIGINT).toHaveLength(1)
    })
})
