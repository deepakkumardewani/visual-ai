import { createHmac } from "node:crypto"

import { beforeEach, describe, expect, it, vi } from "vitest"

import { LOGS_MAX_META_CHARS } from "../lib/web-log-constants.js"
import type { WebLogEvent } from "../lib/web-log-schema.js"

const envMock = vi.hoisted(() => ({
    NODE_ENV: "test" as string,
    LOG_LEVEL: "silent",
    QUEUE_PREFIX: "test",
    AXIOM_TOKEN: undefined as string | undefined,
    AXIOM_EDGE_URL: "https://us-east-1.aws.edge.axiom.co",
    AXIOM_DATASET_API: undefined as string | undefined,
    AXIOM_DATASET_WEB: undefined as string | undefined,
    RELEASE: undefined as string | undefined,
    LOGS_IP_SALT: undefined as string | undefined,
}))
const transportMock = vi.hoisted(() => vi.fn())
const redisExec = vi.hoisted(() => vi.fn())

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
vi.mock("../config/redis.js", () => ({
    redisClient: {
        multi: () => {
            const chain = { incrby: () => chain, expire: () => chain, exec: redisExec }
            return chain
        },
    },
}))

const event: WebLogEvent = {
    level: "error",
    scope: "api",
    message: "boom a@b.com",
    timestamp: "2026-01-01T00:00:00.000Z",
    route: "/",
    release: "web-1",
    userAgent: "vitest",
}

describe("web-log-service (remote logging disabled)", () => {
    beforeEach(() => {
        vi.resetModules()
        transportMock.mockReset()
        redisExec.mockResolvedValue([
            [null, 1],
            [null, 1],
        ])
        envMock.AXIOM_TOKEN = undefined
        envMock.AXIOM_DATASET_WEB = undefined
        envMock.NODE_ENV = "test"
    })

    it("does not ship under NODE_ENV=test even with token and dataset", async () => {
        Object.assign(envMock, { AXIOM_TOKEN: "tok", AXIOM_DATASET_WEB: "web" })
        const { forwardWebLogs } = await import("./web-log-service.js")

        forwardWebLogs([event], {})

        expect(transportMock).not.toHaveBeenCalled()
    })

    it.each([
        ["no token", { AXIOM_TOKEN: undefined, AXIOM_DATASET_WEB: "web" }],
        ["no web dataset", { AXIOM_TOKEN: "tok", AXIOM_DATASET_WEB: undefined }],
        ["neither", { AXIOM_TOKEN: undefined, AXIOM_DATASET_WEB: undefined }],
    ])("drops events without creating a transport or throwing (%s)", async (_label, overrides) => {
        Object.assign(envMock, overrides)
        const { forwardWebLogs } = await import("./web-log-service.js")

        expect(() =>
            forwardWebLogs([event, { ...event, level: "warn" }], { ip: "1.2.3.4" }),
        ).not.toThrow()

        expect(transportMock).not.toHaveBeenCalled()
    })

    it("still accepts events against the daily cap when disabled", async () => {
        const { isWithinDailyCap } = await import("./web-log-service.js")

        await expect(isWithinDailyCap(1)).resolves.toBe(true)
    })
})

describe("web-log-service (remote logging enabled)", () => {
    beforeEach(() => {
        vi.resetModules()
        transportMock.mockReset()
        envMock.AXIOM_TOKEN = "tok"
        envMock.AXIOM_DATASET_WEB = "web-ds"
        envMock.LOGS_IP_SALT = undefined
        envMock.NODE_ENV = "development" // shipping is force-disabled under NODE_ENV=test
    })

    it("ships level labels, web service and per-event release to the web dataset", async () => {
        const lines: string[] = []
        transportMock.mockReturnValue(
            Object.assign(new (await import("node:events")).EventEmitter(), {
                write: (chunk: string) => lines.push(chunk),
                end: vi.fn(),
            }),
        )
        envMock.RELEASE = "api-sha"
        const { forwardWebLogs } = await import("./web-log-service.js")

        forwardWebLogs([event], { userId: "user_1", ingestReqId: "req-1" })

        expect(transportMock).toHaveBeenCalledWith(
            expect.objectContaining({
                options: expect.objectContaining({ dataset: "web-ds" }),
            }),
        )
        const line = JSON.parse(lines[0])
        expect(line).toMatchObject({
            level: "error",
            msg: "boom [email]",
            service: "web",
            release: "web-1",
            userId: "user_1",
            ingestReqId: "req-1",
        })
        envMock.RELEASE = undefined
    })

    it("redacts route, component and source", async () => {
        const lines: string[] = []
        transportMock.mockReturnValue(
            Object.assign(new (await import("node:events")).EventEmitter(), {
                write: (chunk: string) => lines.push(chunk),
                end: vi.fn(),
            }),
        )
        const { forwardWebLogs } = await import("./web-log-service.js")

        forwardWebLogs(
            [{ ...event, route: "/u/a@b.com", component: "C a@b.com", source: "s a@b.com" }],
            {},
        )

        const line = JSON.parse(lines[0])
        expect(JSON.stringify([line.route, line.component, line.source])).not.toContain("a@b.com")
    })
})

describe("hashIp", () => {
    it("is a truncated HMAC-SHA256", async () => {
        const { hashIp } = await import("./web-log-service.js")

        expect(hashIp("1.2.3.4", "salt")).toBe(
            createHmac("sha256", "salt").update("1.2.3.4").digest("hex").slice(0, 16),
        )
    })

    it("returns undefined without a salt or ip", async () => {
        const { hashIp } = await import("./web-log-service.js")

        expect(hashIp("1.2.3.4", undefined)).toBeUndefined()
        expect(hashIp("1.2.3.4", "")).toBeUndefined()
        expect(hashIp(undefined, "salt")).toBeUndefined()
    })
})

describe("capMeta", () => {
    it("returns small meta unchanged and undefined for undefined", async () => {
        const { capMeta } = await import("./web-log-service.js")

        expect(capMeta({ a: 1 })).toEqual({ a: 1 })
        expect(capMeta(undefined)).toBeUndefined()
    })

    it("keeps meta exactly at the limit", async () => {
        const { capMeta } = await import("./web-log-service.js")
        const meta = "x".repeat(LOGS_MAX_META_CHARS - 2) // +2 quotes = limit

        expect(capMeta(meta)).toBe(meta)
    })

    it("replaces oversized meta with a bounded preview", async () => {
        const { capMeta } = await import("./web-log-service.js")

        const capped = capMeta({ blob: "x".repeat(LOGS_MAX_META_CHARS * 2) }) as {
            truncated: boolean
            preview: string
        }

        expect(capped.truncated).toBe(true)
        expect(capped.preview).toHaveLength(LOGS_MAX_META_CHARS)
    })
})
