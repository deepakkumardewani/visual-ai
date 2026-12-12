import { EventEmitter } from "node:events"

import { beforeEach, describe, expect, it, vi } from "vitest"

const TOKEN = "xaat-super-secret-token"
const DATASET = "api-dataset"

const envMock = vi.hoisted(() => ({
    NODE_ENV: "test" as string,
    LOG_LEVEL: "debug" as string,
    AXIOM_TOKEN: undefined as string | undefined,
    AXIOM_EDGE_URL: "https://us-east-1.aws.edge.axiom.co",
    AXIOM_DATASET_API: undefined as string | undefined,
    RELEASE: undefined as string | undefined,
}))

/** In-memory stand-in for a pino destination: records every raw line written to it. */
function createCapture() {
    const lines: string[] = []
    return {
        lines,
        write: (chunk: string) => {
            lines.push(chunk)
            return true
        },
        parsed: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>),
    }
}

const stdoutCapture = vi.hoisted(() => ({ current: undefined as unknown }))
const prettyCapture = vi.hoisted(() => ({ current: undefined as unknown }))
const axiomCapture = vi.hoisted(() => ({ current: undefined as unknown }))
const destinationMock = vi.hoisted(() => vi.fn())
const transportMock = vi.hoisted(() => vi.fn())
const prettyMock = vi.hoisted(() => vi.fn())

vi.mock("pino", async (importOriginal) => {
    const actual = await importOriginal<typeof import("pino")>()
    const wrapped = Object.assign(
        (...args: unknown[]) => Reflect.apply(actual.default, undefined, args),
        actual.default,
        {
            destination: destinationMock,
            transport: transportMock,
        },
    )
    return { default: wrapped }
})

// logger.ts loads pino-pretty lazily through createRequire, which vi.mock("pino-pretty") can't reach.
vi.mock("node:module", async (importOriginal) => {
    const actual = await importOriginal<typeof import("node:module")>()
    return {
        // node:module is typed via `export =`, so the rule mistakes this namespace for a class
        // oxlint-disable-next-line typescript/no-misused-spread
        ...actual,
        createRequire: (url: string) => {
            const realRequire = actual.createRequire(url)
            return Object.assign(
                (id: string) => (id === "pino-pretty" ? prettyMock : realRequire(id)),
                realRequire,
            )
        },
    }
})
vi.mock("../config/env.js", () => ({ env: envMock }))

type Capture = ReturnType<typeof createCapture>

function stdout() {
    return stdoutCapture.current as Capture
}
function pretty() {
    return prettyCapture.current as Capture
}
function axiom() {
    return axiomCapture.current as Capture
}

function createFakeTransport(capture: Capture) {
    return Object.assign(new EventEmitter(), { write: capture.write, end: vi.fn() })
}

async function loadLogger() {
    return import("./logger.js")
}

function enableAxiom() {
    envMock.AXIOM_TOKEN = TOKEN
    envMock.AXIOM_DATASET_API = DATASET
}

describe("logger", () => {
    beforeEach(() => {
        vi.resetModules()
        vi.clearAllMocks()
        envMock.NODE_ENV = "test"
        envMock.LOG_LEVEL = "debug"
        envMock.AXIOM_TOKEN = undefined
        envMock.AXIOM_EDGE_URL = "https://us-east-1.aws.edge.axiom.co"
        envMock.AXIOM_DATASET_API = undefined
        envMock.RELEASE = undefined
        stdoutCapture.current = createCapture()
        prettyCapture.current = createCapture()
        axiomCapture.current = createCapture()
        destinationMock.mockImplementation(() => stdoutCapture.current)
        prettyMock.mockImplementation(() => prettyCapture.current)
        transportMock.mockImplementation(() => createFakeTransport(axiom()))
    })

    describe("stdout format", () => {
        it.each(["development", "staging", "test"])(
            "uses pino-pretty (not JSON) when NODE_ENV is %s",
            async (nodeEnv) => {
                envMock.NODE_ENV = nodeEnv

                const { logger } = await loadLogger()
                logger.info("hello")

                expect(prettyMock).toHaveBeenCalledWith(
                    expect.objectContaining({
                        colorize: true,
                        singleLine: true,
                        translateTime: "SYS:HH:MM:ss.l",
                        messageFormat: "{msg}",
                    }),
                )
                expect(destinationMock).not.toHaveBeenCalled()
                expect(pretty().lines).toHaveLength(1)
                expect(stdout().lines).toHaveLength(0)
            },
        )

        it("hides the Axiom-only base fields in pretty output", async () => {
            envMock.NODE_ENV = "development"

            await loadLogger()

            const options = prettyMock.mock.calls[0][0] as { ignore: string }
            const ignored = options.ignore.split(",")
            expect(ignored).toEqual(
                expect.arrayContaining(["pid", "hostname", "module", "env", "service", "release"]),
            )
        })

        it("writes JSON lines to fd 1 in production, without pretty", async () => {
            envMock.NODE_ENV = "production"

            const { logger } = await loadLogger()
            logger.info("hello")

            expect(prettyMock).not.toHaveBeenCalled()
            expect(destinationMock).toHaveBeenCalledWith(1)
            expect(stdout().parsed()[0]).toMatchObject({ msg: "hello", level: 30 })
        })
    })

    describe("base fields", () => {
        it("tags env, service and release on every line", async () => {
            envMock.NODE_ENV = "production"
            envMock.RELEASE = "abc1234"

            const { logger } = await loadLogger()
            logger.info("hello")

            expect(stdout().parsed()[0]).toMatchObject({
                env: "production",
                service: "api",
                release: "abc1234",
            })
        })

        it("falls back to release 'unknown' when RELEASE is unset", async () => {
            envMock.NODE_ENV = "production"

            const { logger } = await loadLogger()
            logger.info("hello")

            expect(stdout().parsed()[0].release).toBe("unknown")
        })
    })

    describe("remote logging config", () => {
        it("ships to Axiom when both token and dataset are set", async () => {
            envMock.NODE_ENV = "production"
            enableAxiom()
            envMock.AXIOM_EDGE_URL = "https://eu-central-1.aws.edge.axiom.co"

            const { logger, isRemoteLoggingEnabled } = await loadLogger()
            logger.info("hello")

            expect(isRemoteLoggingEnabled).toBe(true)
            expect(transportMock).toHaveBeenCalledTimes(1)
            expect(transportMock).toHaveBeenCalledWith({
                target: "@axiomhq/pino",
                options: {
                    token: TOKEN,
                    dataset: DATASET,
                    edgeUrl: "https://eu-central-1.aws.edge.axiom.co",
                },
            })
            expect(axiom().parsed()[0]).toMatchObject({ msg: "hello", service: "api" })
            expect(stdout().parsed()).toHaveLength(1)
        })

        it.each([
            ["token missing", { AXIOM_DATASET_API: DATASET }],
            ["dataset missing", { AXIOM_TOKEN: TOKEN }],
            ["both missing", {}],
        ])("ships nothing and does not crash when %s", async (_label, overrides) => {
            envMock.NODE_ENV = "production"
            Object.assign(envMock, overrides)

            const { logger, isRemoteLoggingEnabled, remoteLoggingStatusMessage } =
                await loadLogger()
            logger.info("hello")

            expect(isRemoteLoggingEnabled).toBe(false)
            expect(transportMock).not.toHaveBeenCalled()
            expect(remoteLoggingStatusMessage).toMatch(/disabled/i)
            expect(stdout().lines).toHaveLength(1)
        })

        it("announces remote logging with the dataset but never the token", async () => {
            envMock.NODE_ENV = "production"
            enableAxiom()

            const { remoteLoggingStatusMessage } = await loadLogger()

            expect(remoteLoggingStatusMessage).toMatch(/enabled/i)
            expect(remoteLoggingStatusMessage).toContain(DATASET)
            expect(remoteLoggingStatusMessage).not.toContain(TOKEN)
        })

        it("does not leak the token in the disabled message either", async () => {
            envMock.AXIOM_TOKEN = TOKEN

            const { remoteLoggingStatusMessage } = await loadLogger()

            expect(remoteLoggingStatusMessage).not.toContain(TOKEN)
        })

        it("sends raw JSON to Axiom even when stdout is pretty", async () => {
            envMock.NODE_ENV = "development"
            enableAxiom()

            const { logger } = await loadLogger()
            logger.warn({ foo: "bar" }, "careful")

            expect(axiom().parsed()[0]).toMatchObject({ msg: "careful", foo: "bar", level: 40 })
            expect(pretty().lines).toHaveLength(1)
        })
    })

    describe("stream levels", () => {
        it("honours LOG_LEVEL=debug on both streams", async () => {
            envMock.NODE_ENV = "production"
            envMock.LOG_LEVEL = "debug"
            enableAxiom()

            const { logger } = await loadLogger()
            logger.debug("dbg")
            logger.trace("trc")

            expect(
                stdout()
                    .parsed()
                    .map((l) => l.msg),
            ).toEqual(["dbg"])
            expect(
                axiom()
                    .parsed()
                    .map((l) => l.msg),
            ).toEqual(["dbg"])
        })

        it("drops lines below LOG_LEVEL=warn on both streams", async () => {
            envMock.NODE_ENV = "production"
            envMock.LOG_LEVEL = "warn"
            enableAxiom()

            const { logger } = await loadLogger()
            logger.info("nope")
            logger.warn("yes")
            logger.error("also")

            expect(
                stdout()
                    .parsed()
                    .map((l) => l.msg),
            ).toEqual(["yes", "also"])
            expect(
                axiom()
                    .parsed()
                    .map((l) => l.msg),
            ).toEqual(["yes", "also"])
        })
    })

    describe("redaction", () => {
        it("removes sensitive request headers from stdout and Axiom output", async () => {
            envMock.NODE_ENV = "production"
            enableAxiom()

            const { logger } = await loadLogger()
            logger.info(
                {
                    req: {
                        headers: {
                            authorization: "Bearer secret-a",
                            cookie: "session=secret-b",
                            "x-api-key": "secret-c",
                            "x-auth-token": "secret-d",
                            accept: "application/json",
                        },
                    },
                },
                "request",
            )

            for (const capture of [stdout(), axiom()]) {
                const [line] = capture.parsed()
                expect((line.req as { headers: object }).headers).toEqual({
                    accept: "application/json",
                })
                expect(capture.lines[0]).not.toMatch(/secret-[a-d]/)
            }
        })
    })

    describe("createLogger", () => {
        it("returns a child logger tagged with the module", async () => {
            envMock.NODE_ENV = "production"

            const { createLogger } = await loadLogger()
            createLogger("payments").info("hi")

            expect(stdout().parsed()[0]).toMatchObject({ module: "payments", msg: "hi" })
        })
    })
})

describe("shortId", () => {
    beforeEach(() => {
        vi.resetModules()
        destinationMock.mockImplementation(() => createCapture())
        prettyMock.mockImplementation(() => createCapture())
    })

    it("returns a dash when the id is missing", async () => {
        const { shortId } = await loadLogger()

        expect(shortId(undefined)).toBe("-")
        expect(shortId("")).toBe("-")
    })

    it("truncates to 8 characters by default", async () => {
        const { shortId } = await loadLogger()

        expect(shortId("abcdefghijklmnop")).toBe("abcdefgh")
    })

    it("truncates to a custom length", async () => {
        const { shortId } = await loadLogger()

        expect(shortId("abcdefghijklmnop", 4)).toBe("abcd")
    })
})
