import { EventEmitter } from "node:events"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const TOKEN = "xaat-super-secret-token"

const envMock = vi.hoisted(() => ({
    NODE_ENV: "production" as string,
    AXIOM_TOKEN: undefined as string | undefined,
    AXIOM_EDGE_URL: "https://us-east-1.aws.edge.axiom.co",
    AXIOM_DATASET_API: undefined as string | undefined,
    AXIOM_DATASET_WEB: undefined as string | undefined,
    RELEASE: undefined as string | undefined,
}))
const transportMock = vi.hoisted(() => vi.fn())

vi.mock("pino", async (importOriginal) => {
    const actual = await importOriginal<typeof import("pino")>()
    const wrapped = Object.assign(
        (...args: unknown[]) => Reflect.apply(actual.default, undefined, args),
        actual.default,
        { transport: transportMock },
    )
    return { default: wrapped }
})
vi.mock("../config/env.js", () => ({ env: envMock }))

class FakeTransport extends EventEmitter {
    readonly lines: string[] = []
    /** When true, end() never emits "close", simulating a dead network flush. */
    constructor(private readonly closesOnEnd: boolean) {
        super()
    }
    write = (chunk: string) => {
        this.lines.push(chunk)
        return true
    }
    end = vi.fn(() => {
        if (this.closesOnEnd) queueMicrotask(() => this.emit("close"))
    })
}

function nextTransport(closesOnEnd = true) {
    const transport = new FakeTransport(closesOnEnd)
    transportMock.mockReturnValueOnce(transport)
    return transport
}

describe("axiom-transport", () => {
    beforeEach(() => {
        vi.resetModules()
        transportMock.mockReset()
        envMock.NODE_ENV = "production"
        envMock.AXIOM_TOKEN = TOKEN
        envMock.AXIOM_EDGE_URL = "https://us-east-1.aws.edge.axiom.co"
        envMock.RELEASE = "rel-1"
        envMock.AXIOM_DATASET_API = undefined
        envMock.AXIOM_DATASET_WEB = undefined
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    describe("createAxiomTransport", () => {
        it("returns null without creating a worker when the token is missing", async () => {
            envMock.AXIOM_TOKEN = undefined
            const { createAxiomTransport } = await import("./axiom-transport.js")

            expect(createAxiomTransport("ds")).toBeNull()
            expect(transportMock).not.toHaveBeenCalled()
        })

        it("returns null under NODE_ENV=test even with a token and dataset", async () => {
            envMock.NODE_ENV = "test"
            envMock.AXIOM_DATASET_API = "api-ds"
            envMock.AXIOM_DATASET_WEB = "web-ds"
            const { createAxiomTransport, isRemoteLoggingEnabled, isWebShippingEnabled } =
                await import("./axiom-transport.js")

            expect(createAxiomTransport("ds")).toBeNull()
            expect(isRemoteLoggingEnabled).toBe(false)
            expect(isWebShippingEnabled).toBe(false)
            expect(transportMock).not.toHaveBeenCalled()
        })

        it("reports both flags enabled outside test with a token and datasets", async () => {
            envMock.AXIOM_DATASET_API = "api-ds"
            envMock.AXIOM_DATASET_WEB = "web-ds"
            const { isRemoteLoggingEnabled, isWebShippingEnabled } =
                await import("./axiom-transport.js")

            expect(isRemoteLoggingEnabled).toBe(true)
            expect(isWebShippingEnabled).toBe(true)
        })

        it("returns null without creating a worker when the dataset is missing", async () => {
            const { createAxiomTransport } = await import("./axiom-transport.js")

            expect(createAxiomTransport(undefined)).toBeNull()
            expect(transportMock).not.toHaveBeenCalled()
        })

        it("reports a worker error to stderr with dataset context, without the token or a crash", async () => {
            const transport = nextTransport()
            const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
            const { createAxiomTransport } = await import("./axiom-transport.js")
            createAxiomTransport("my-ds")

            expect(() => transport.emit("error", new Error("worker died"))).not.toThrow()

            expect(consoleError).toHaveBeenCalledTimes(1)
            const message = String(consoleError.mock.calls[0][0])
            expect(message).toContain("my-ds")
            expect(message).toContain("worker died")
            expect(message).not.toContain(TOKEN)
        })
    })

    describe("createAxiomLogger", () => {
        it("is a silent no-op logger when disabled", async () => {
            envMock.AXIOM_TOKEN = undefined
            const { createAxiomLogger } = await import("./axiom-transport.js")

            const log = createAxiomLogger({ dataset: "ds", service: "web" })

            expect(log.level).toBe("silent")
            expect(() => log.error("x")).not.toThrow()
            expect(transportMock).not.toHaveBeenCalled()
        })

        it("ships to the given dataset with service and release in the base", async () => {
            const transport = nextTransport()
            const { createAxiomLogger } = await import("./axiom-transport.js")

            const log = createAxiomLogger({ dataset: "ds", service: "web" })
            log.error("boom")

            expect(transportMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    options: {
                        token: TOKEN,
                        dataset: "ds",
                        edgeUrl: "https://us-east-1.aws.edge.axiom.co",
                    },
                }),
            )
            expect(JSON.parse(transport.lines[0])).toMatchObject({
                msg: "boom",
                level: 50,
                service: "web",
                env: "production",
                release: "rel-1",
            })
        })

        it("ships level labels and omits the API release when asked", async () => {
            const transport = nextTransport()
            const { createAxiomLogger } = await import("./axiom-transport.js")

            const log = createAxiomLogger({
                dataset: "ds",
                service: "web",
                levelAsLabel: true,
                omitBaseRelease: true,
            })
            log.warn({ release: "web-build" }, "careful")

            const line = JSON.parse(transport.lines[0])
            expect(line.level).toBe("warn")
            expect(line.release).toBe("web-build")
            expect(line.service).toBe("web")
        })

        it("omits release entirely when omitBaseRelease is set and the event has none", async () => {
            const transport = nextTransport()
            const { createAxiomLogger } = await import("./axiom-transport.js")

            createAxiomLogger({ dataset: "ds", service: "web", omitBaseRelease: true }).warn("x")

            expect(JSON.parse(transport.lines[0])).not.toHaveProperty("release")
        })
    })

    describe("buildBaseFields", () => {
        it("uses 'unknown' when RELEASE is unset", async () => {
            envMock.RELEASE = undefined
            const { buildBaseFields } = await import("./axiom-transport.js")
            const { WEB_LOG_UNKNOWN_RELEASE } = await import("@visual-ai/shared")

            expect(buildBaseFields("api")).toMatchObject({
                env: "production",
                service: "api",
                release: WEB_LOG_UNKNOWN_RELEASE,
            })
        })
    })

    describe("closeLogTransports", () => {
        it("ends every open transport and resolves once they close", async () => {
            const first = nextTransport()
            const second = nextTransport()
            const { createAxiomTransport, closeLogTransports } =
                await import("./axiom-transport.js")
            createAxiomTransport("a")
            createAxiomTransport("b")

            await closeLogTransports()

            expect(first.end).toHaveBeenCalledTimes(1)
            expect(second.end).toHaveBeenCalledTimes(1)
        })

        it("resolves immediately when nothing is open", async () => {
            const { closeLogTransports } = await import("./axiom-transport.js")

            await expect(closeLogTransports()).resolves.toBeUndefined()
        })

        it("only ends a transport once across repeated calls", async () => {
            const transport = nextTransport()
            const { createAxiomTransport, closeLogTransports } =
                await import("./axiom-transport.js")
            createAxiomTransport("a")

            await closeLogTransports()
            await closeLogTransports()

            expect(transport.end).toHaveBeenCalledTimes(1)
        })

        it("resolves within the timeout even if a transport never closes", async () => {
            vi.useFakeTimers()
            const stuck = nextTransport(false)
            const { createAxiomTransport, closeLogTransports, TRANSPORT_CLOSE_TIMEOUT_MS } =
                await import("./axiom-transport.js")
            createAxiomTransport("a")

            let resolved = false
            const pending = closeLogTransports().then(() => {
                resolved = true
            })
            await vi.advanceTimersByTimeAsync(TRANSPORT_CLOSE_TIMEOUT_MS - 1)
            expect(resolved).toBe(false)
            await vi.advanceTimersByTimeAsync(1)
            await pending

            expect(stuck.end).toHaveBeenCalledTimes(1)
            expect(resolved).toBe(true)
        })
    })
})
