import { beforeEach, describe, expect, it, vi } from "vitest"

const add = vi.fn()
const createRedisClient = vi.fn(() => ({ host: "mock-redis" }))
const setStatus = vi.fn()
const isFlagEnabled = vi.fn().mockResolvedValue(true)
const queueCtorArgs: unknown[][] = []

vi.mock("bullmq", () => ({
    Queue: class {
        add = add
        constructor(...args: unknown[]) {
            queueCtorArgs.push(args)
        }
    },
}))

vi.mock("../config/env.js", () => ({
    env: { QUEUE_PREFIX: "test" },
}))

vi.mock("../config/redis.js", () => ({ createRedisClient }))

vi.mock("../lib/logger.js", () => ({
    createLogger: () => ({ info: vi.fn(), error: vi.fn() }),
}))

vi.mock("../services/flag-service.js", () => ({ isFlagEnabled }))

vi.mock("../services/redis-service.js", () => ({
    RedisService: class {
        setStatus = setStatus
    },
}))

const { enqueueGeneration, GENERATION_QUEUE_NAME, generationQueue, queueConnection } =
    await import("./generation-queue.js")

// Snapshot import-time calls: later suites call vi.clearAllMocks(), which would erase them under shuffle.
const redisClientCalls = [...createRedisClient.mock.calls]

describe("generation queue module", () => {
    it("names the queue from QUEUE_PREFIX", () => {
        expect(GENERATION_QUEUE_NAME).toBe("test-generation")
    })

    it("creates a Redis connection that does not retry per request", () => {
        expect(redisClientCalls).toEqual([[{ maxRetriesPerRequest: null }]])
        expect(queueConnection).toEqual({ host: "mock-redis" })
    })

    it("constructs a BullMQ queue with retry and retention defaults", () => {
        expect(queueCtorArgs[0]).toEqual([
            "test-generation",
            {
                connection: { host: "mock-redis" },
                defaultJobOptions: {
                    attempts: 2,
                    backoff: { type: "exponential", delay: 5000 },
                    removeOnComplete: { age: 3600 },
                    removeOnFail: { age: 86400 },
                },
            },
        ])
        expect(generationQueue.add).toBe(add)
    })
})

describe("enqueueGeneration", () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it("throws when an image job is missing jobId", async () => {
        await expect(
            enqueueGeneration({ kind: "image", body: { jobId: "" } as never, isPro: false }),
        ).rejects.toMatchObject({
            name: "BadRequestError",
            message: "jobId is required",
            statusCode: 400,
        })

        expect(setStatus).not.toHaveBeenCalled()
        expect(add).not.toHaveBeenCalled()
    })

    it("throws when a transform job is missing jobId", async () => {
        await expect(
            enqueueGeneration({
                kind: "upscale",
                props: { body: {} } as never,
                isPro: false,
            }),
        ).rejects.toMatchObject({
            name: "BadRequestError",
            message: "jobId is required",
            statusCode: 400,
        })
    })

    it("marks the job processing and enqueues an image job", async () => {
        const data = { kind: "image" as const, body: { jobId: "job_img" } as never, isPro: false }

        await enqueueGeneration(data)

        expect(setStatus).toHaveBeenCalledWith("job_img", {
            status: "processing",
            image: undefined,
            userCreditsRemaining: null,
        })
        expect(add).toHaveBeenCalledWith("image", data, { jobId: "job_img", priority: 10 })
    })

    it("gives Pro jobs priority 1", async () => {
        const data = { kind: "image" as const, body: { jobId: "job_pro" } as never, isPro: true }

        await enqueueGeneration(data)

        expect(add).toHaveBeenCalledWith("image", data, { jobId: "job_pro", priority: 1 })
    })

    it("reads jobId from props.body for transform jobs", async () => {
        const data = {
            kind: "colorize" as const,
            props: { body: { jobId: "job_color" } } as never,
            isPro: false,
        }

        await enqueueGeneration(data)

        expect(setStatus).toHaveBeenCalledWith("job_color", expect.any(Object))
        expect(add).toHaveBeenCalledWith("colorize", data, { jobId: "job_color", priority: 10 })
    })

    it("enqueues a media job with its jobId as the BullMQ job id so a repeat is deduplicated", async () => {
        const data = {
            kind: "music" as const,
            body: { jobId: "job_music", userId: "user_1", modelKey: "LYRIA_2" as const },
            isPro: false,
        }

        await enqueueGeneration(data)

        expect(setStatus).toHaveBeenCalledWith("job_music", expect.any(Object))
        expect(add).toHaveBeenCalledTimes(1)
        expect(add).toHaveBeenCalledWith("music", data, { jobId: "job_music", priority: 10 })
    })

    it("throws when a media job is missing jobId", async () => {
        await expect(
            enqueueGeneration({
                kind: "speech",
                body: { jobId: "", userId: "user_1", modelKey: "INWORLD_TTS_2" },
                isPro: false,
            }),
        ).rejects.toMatchObject({ message: "jobId is required", statusCode: 400 })

        expect(add).not.toHaveBeenCalled()
    })

    it("refuses a media job whose flag is OFF before any status write or enqueue", async () => {
        isFlagEnabled.mockResolvedValueOnce(false)

        await expect(
            enqueueGeneration({
                kind: "video",
                body: { jobId: "job_v", userId: "user_1", modelKey: "WAN_2_5" as never },
                isPro: false,
            }),
        ).rejects.toMatchObject({ statusCode: 404 })

        expect(isFlagEnabled).toHaveBeenCalledWith("video", "user_1")
        expect(setStatus).not.toHaveBeenCalled()
        expect(add).not.toHaveBeenCalled()
    })

    it("does not flag-check image jobs", async () => {
        await enqueueGeneration({ kind: "image", body: { jobId: "job_i" } as never, isPro: false })
        expect(isFlagEnabled).not.toHaveBeenCalled()
    })
})
