import { FEATURE_FLAG_KEYS, FEATURE_FLAGS } from "@visual-ai/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Stateful Redis fake. `eval` emulates the service's compare-and-set script (KEYS: version,
 * cache; ARGV: expected version, value, TTL) so races can be replayed against real state.
 */
const mocks = vi.hoisted(() => {
    const store = new Map<string, string>()
    const get = vi.fn(async (key: string) => store.get(key) ?? null)
    const del = vi.fn(async (key: string) => Number(store.delete(key)))
    const incr = vi.fn(async (key: string) => {
        const next = Number(store.get(key) ?? 0) + 1
        store.set(key, String(next))
        return next
    })
    const evalScript = vi.fn(
        async (
            _script: string,
            _n: number,
            versionKey: string,
            cacheKey: string,
            ...argv: unknown[]
        ) => {
            const [expected, value] = argv as [string, string]
            if ((store.get(versionKey) ?? "") !== expected) return 0
            store.set(cacheKey, value)
            return 1
        },
    )
    const run = async (op: () => Promise<unknown>) => {
        try {
            return [null, await op()]
        } catch (err) {
            return [err, null]
        }
    }
    const multi = vi.fn(() => {
        const ops: (() => Promise<unknown>)[] = []
        const chain = {
            incr: (key: string) => (ops.push(() => incr(key)), chain),
            del: (key: string) => (ops.push(() => del(key)), chain),
            exec: async () => Promise.all(ops.map(run)),
        }
        return chain
    })
    return {
        store,
        redis: { get, del, incr, eval: evalScript, multi },
        flagModel: { find: vi.fn(), bulkWrite: vi.fn(), findOneAndUpdate: vi.fn() },
        env: { E2E_USER_IDS: ["e2e_1"] as string[] },
        logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
    }
})

vi.mock("../config/env.js", () => ({ env: mocks.env }))
vi.mock("../config/redis.js", () => ({ redisClient: mocks.redis }))
vi.mock("../lib/logger.js", () => ({ createLogger: () => mocks.logger }))
vi.mock("../models/flag.js", () => ({ FlagModel: mocks.flagModel }))

const service = await import("./flag-service.js")

const lean = (rows: unknown) => ({ lean: () => Promise.resolve(rows) })
const rowsFor = (enabled: string[]) =>
    FEATURE_FLAG_KEYS.map((key) => ({ key, enabled: enabled.includes(key) }))
const cachedStates = () => JSON.parse(mocks.store.get(service.FLAGS_CACHE_KEY) ?? "null")

beforeEach(() => {
    vi.clearAllMocks()
    mocks.store.clear()
})

describe("getFlagStates", () => {
    it("reads the DB on a cache miss and caches the result with a TTL", async () => {
        mocks.flagModel.find.mockReturnValue(lean(rowsFor(["song"])))
        const states = await service.getFlagStates()
        expect(states.song).toBe(true)
        expect(states.video).toBe(false)
        expect(mocks.redis.eval).toHaveBeenCalledWith(
            expect.any(String),
            2,
            service.FLAGS_CACHE_VERSION_KEY,
            service.FLAGS_CACHE_KEY,
            "",
            expect.any(String),
            service.FLAGS_CACHE_TTL_SECONDS,
        )
        expect(cachedStates()).toMatchObject({ song: true, video: false })
    })

    it("serves from cache without touching the DB", async () => {
        mocks.store.set(service.FLAGS_CACHE_KEY, JSON.stringify({ music: true }))
        const states = await service.getFlagStates()
        expect(states.music).toBe(true)
        expect(states.song).toBe(false)
        expect(mocks.flagModel.find).not.toHaveBeenCalled()
    })

    it("treats a flag missing from the DB as OFF", async () => {
        mocks.flagModel.find.mockReturnValue(lean([]))
        expect(Object.values(await service.getFlagStates()).every((v) => v === false)).toBe(true)
    })

    it("falls back to the DB, uncached, when Redis reads fail", async () => {
        // Both the cache read and the version read fail; the fill is skipped, not guessed.
        mocks.redis.get
            .mockRejectedValueOnce(new Error("redis down"))
            .mockRejectedValueOnce(new Error("redis down"))
        mocks.flagModel.find.mockReturnValue(lean(rowsFor(["video"])))
        expect((await service.getFlagStates()).video).toBe(true)
        expect(mocks.logger.error).toHaveBeenCalled()
        expect(mocks.redis.eval).not.toHaveBeenCalled()
    })

    it("discards an unparseable cache entry", async () => {
        mocks.store.set(service.FLAGS_CACHE_KEY, "{not json")
        mocks.flagModel.find.mockReturnValue(lean(rowsFor(["speech"])))
        expect((await service.getFlagStates()).speech).toBe(true)
    })

    it("still answers when the cache write fails", async () => {
        mocks.redis.eval.mockRejectedValueOnce(new Error("redis down"))
        mocks.flagModel.find.mockReturnValue(lean(rowsFor(["song"])))
        expect((await service.getFlagStates()).song).toBe(true)
    })

    it("fails closed (all OFF, uncached) when the DB errors", async () => {
        mocks.flagModel.find.mockReturnValue({
            lean: () => Promise.reject(new Error("mongo down")),
        })
        const states = await service.getFlagStates()
        expect(Object.values(states).every((v) => v === false)).toBe(true)
        expect(mocks.store.has(service.FLAGS_CACHE_KEY)).toBe(false)
        expect(mocks.logger.error).toHaveBeenCalled()
    })

    it("never re-caches pre-toggle state when a read races a toggle (FF-CACHE)", async () => {
        let resolveStaleRead: (rows: unknown) => void = () => {}
        mocks.flagModel.find.mockReturnValueOnce({
            lean: () => new Promise((resolve) => (resolveStaleRead = resolve)),
        })
        const racingRead = service.getFlagStates()
        await vi.waitFor(() => expect(mocks.flagModel.find).toHaveBeenCalled())

        // Admin turns song OFF while the read above is still waiting on Mongo.
        mocks.flagModel.findOneAndUpdate.mockReturnValue(
            lean({ key: "song", enabled: false, updatedAt: new Date(), updatedBy: "admin_1" }),
        )
        await service.setFlagEnabled("song", false, "admin_1")

        resolveStaleRead(rowsFor(["song"]))
        expect((await racingRead).song).toBe(true)
        expect(mocks.store.has(service.FLAGS_CACHE_KEY)).toBe(false)

        mocks.flagModel.find.mockReturnValue(lean(rowsFor([])))
        expect((await service.getFlagStates()).song).toBe(false)
        expect(cachedStates()).toMatchObject({ song: false })
    })
})

describe("resolveFlagsForUser / isFlagEnabled", () => {
    it("forces every flag ON for the e2e user without reading state", async () => {
        const states = await service.resolveFlagsForUser("e2e_1")
        expect(Object.values(states).every((v) => v === true)).toBe(true)
        expect(mocks.flagModel.find).not.toHaveBeenCalled()
    })

    it("does not elevate other or anonymous users", async () => {
        mocks.flagModel.find.mockReturnValue(lean(rowsFor([])))
        expect(await service.isFlagEnabled("song", "user_1")).toBe(false)
        expect(await service.isFlagEnabled("song", undefined)).toBe(false)
        expect(await service.isFlagEnabled("song", "e2e_1")).toBe(true)
    })
})

describe("seedFlags", () => {
    it("upserts every registry flag with $setOnInsert only, as OFF", async () => {
        mocks.flagModel.bulkWrite.mockResolvedValue({})
        mocks.store.set(service.FLAGS_CACHE_KEY, "{}")
        await service.seedFlags()
        const ops = mocks.flagModel.bulkWrite.mock.calls[0][0]
        expect(ops).toHaveLength(FEATURE_FLAGS.length)
        for (const op of ops) {
            expect(op.updateOne.upsert).toBe(true)
            expect(Object.keys(op.updateOne.update)).toEqual(["$setOnInsert"])
            expect(op.updateOne.update.$setOnInsert.enabled).toBe(false)
        }
        expect(mocks.store.has(service.FLAGS_CACHE_KEY)).toBe(false)
        expect(mocks.store.get(service.FLAGS_CACHE_VERSION_KEY)).toBe("1")
    })

    it("logs and swallows a seeding failure", async () => {
        mocks.flagModel.bulkWrite.mockRejectedValue(new Error("mongo down"))
        await expect(service.seedFlags()).resolves.toBeUndefined()
        expect(mocks.logger.error).toHaveBeenCalled()
    })
})

describe("listAdminFlags", () => {
    it("lists registry flags first and marks DB-only flags stale", async () => {
        const at = new Date("2026-01-02T03:04:05.000Z")
        mocks.flagModel.find.mockReturnValue(
            lean([
                { key: "song", enabled: true, updatedAt: at, updatedBy: "admin_1" },
                { key: "zzz-old", enabled: true, updatedAt: at, updatedBy: null },
                { key: "aaa-old", enabled: false, updatedAt: at, updatedBy: null },
            ]),
        )
        const flags = await service.listAdminFlags()
        expect(flags.slice(0, FEATURE_FLAGS.length).map((f) => f.key)).toEqual([
            ...FEATURE_FLAG_KEYS,
        ])
        expect(flags[0]).toMatchObject({
            key: "song",
            label: "Song studio",
            group: "studio",
            path: "/audio/song",
            enabled: true,
            stale: false,
            updatedAt: at.toISOString(),
            updatedBy: "admin_1",
        })
        expect(flags[1]).toMatchObject({ key: "music", enabled: false, updatedAt: null })
        expect(flags.slice(FEATURE_FLAGS.length)).toEqual([
            expect.objectContaining({
                key: "aaa-old",
                stale: true,
                label: "aaa-old",
                group: null,
                path: null,
            }),
            expect.objectContaining({ key: "zzz-old", stale: true }),
        ])
    })
})

describe("setFlagEnabled", () => {
    it("persists the toggle with the admin id, then busts the cache and bumps the version", async () => {
        mocks.store.set(service.FLAGS_CACHE_KEY, JSON.stringify({ song: false }))
        mocks.flagModel.findOneAndUpdate.mockReturnValue(
            lean({ key: "song", enabled: true, updatedAt: new Date(), updatedBy: "admin_1" }),
        )
        const dto = await service.setFlagEnabled("song", true, "admin_1")
        expect(dto).toMatchObject({
            key: "song",
            group: "studio",
            path: "/audio/song",
            enabled: true,
            updatedBy: "admin_1",
        })
        expect(mocks.flagModel.findOneAndUpdate.mock.calls[0][1].$set).toMatchObject({
            enabled: true,
            updatedBy: "admin_1",
        })
        expect(mocks.store.has(service.FLAGS_CACHE_KEY)).toBe(false)
        expect(mocks.store.get(service.FLAGS_CACHE_VERSION_KEY)).toBe("1")
        expect(mocks.flagModel.findOneAndUpdate.mock.invocationCallOrder[0]).toBeLessThan(
            mocks.redis.incr.mock.invocationCallOrder[0],
        )
    })

    it("rejects a key outside the registry with 404", async () => {
        await expect(service.setFlagEnabled("stale", true, "admin_1")).rejects.toMatchObject({
            statusCode: 404,
        })
        expect(mocks.flagModel.findOneAndUpdate).not.toHaveBeenCalled()
    })

    it("still succeeds, and logs, when the cache bust fails", async () => {
        mocks.redis.del.mockRejectedValueOnce(new Error("redis down"))
        mocks.flagModel.findOneAndUpdate.mockReturnValue(
            lean({ key: "song", enabled: false, updatedAt: new Date(), updatedBy: "a" }),
        )
        await expect(service.setFlagEnabled("song", false, "a")).resolves.toBeDefined()
        expect(mocks.logger.error).toHaveBeenCalled()
    })
})
