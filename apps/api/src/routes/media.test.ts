import { beforeEach, describe, expect, it, vi } from "vitest"

const enqueueGeneration = vi.hoisted(() => vi.fn())
const resolveUserIsPro = vi.hoisted(() => vi.fn())
const checkPromptSafety = vi.hoisted(() => vi.fn())
const getAvailableCredits = vi.hoisted(() => vi.fn())
const updateAndGetUserCredits = vi.hoisted(() => vi.fn())
const runReplicate = vi.hoisted(() => vi.fn())
const hasExistingJob = vi.hoisted(() => vi.fn())
const assets = vi.hoisted(() => ({
    createVersion: vi.fn(),
    deleteMediaAsset: vi.fn(),
    deleteMediaAssets: vi.fn(),
    updateMediaAsset: vi.fn(),
    getMediaAsset: vi.fn(),
    listMediaAssets: vi.fn(),
    persistMediaAsset: vi.fn(),
    copyMediaAssetToCloudinary: vi.fn(),
    discardMediaAsset: vi.fn(),
}))
const uploadModel = vi.hoisted(() => ({ findOne: vi.fn() }))
const multerOptions = vi.hoisted(() => ({ current: undefined as any }))
const uploads = vi.hoisted(() => ({
    createMediaUpload: vi.fn(),
    removeTempFile: vi.fn(),
    rateLimited: vi.fn(),
    mapUploadError: vi.fn(),
    // What the kind-specific multer instance does with the request: set req.file/body or fail.
    parse: vi.fn(),
    singleField: vi.fn(),
}))

vi.mock("../middlewares/clerk.js", () => ({
    requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}))
const ALL_ON = {
    song: true,
    music: true,
    speech: true,
    video: true,
    "image-watermark": true,
    "video-watermark": true,
    autocaption: true,
    sketch: true,
}
const flagStates = vi.hoisted(() => vi.fn())

const requireFlagKeys = vi.hoisted(() => [] as string[])

vi.mock("../middlewares/require-flag.js", () => ({
    requireFlag: (key: string) => {
        requireFlagKeys.push(key)
        return (_req: unknown, _res: unknown, next: () => void) => next()
    },
    requireAnyFlag: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}))
vi.mock("../services/flag-service.js", () => ({ resolveFlagsForUser: flagStates }))
vi.mock("../services/media-asset-service.js", () => assets)
vi.mock("../middlewares/rate-limit.js", () => ({
    uploadRateLimiter: (_req: unknown, _res: unknown, next: (err?: unknown) => void) =>
        uploads.rateLimited(next),
}))
vi.mock("../middlewares/multer.js", () => {
    const handlerFor = (kind: string) => ({
        single: (field: string) => {
            uploads.singleField(kind, field)
            return (req: unknown, res: unknown, cb: (err?: unknown) => void) =>
                uploads.parse(req, res, cb)
        },
    })
    return {
        mapUploadError: uploads.mapUploadError,
        UPLOAD_BY_KIND: {
            audio: handlerFor("audio"),
            image: handlerFor("image"),
            video: handlerFor("video"),
        },
    }
})
vi.mock("../lib/media-upload.js", async () => {
    const actual =
        await vi.importActual<typeof import("../lib/media-upload.js")>("../lib/media-upload.js")
    return {
        ...actual,
        createMediaUpload: uploads.createMediaUpload,
        removeTempFile: uploads.removeTempFile,
    }
})
// Real multipart parsing is out of scope; capture the options so the limits and filter are tested.
vi.mock("multer", () => {
    const multer: any = (options: unknown) => {
        multerOptions.current = options
        return {
            single: () => (_req: unknown, _res: unknown, next: () => void) => next(),
        }
    }
    multer.memoryStorage = () => "memory"
    multer.diskStorage = () => "disk"
    return { default: multer }
})
vi.mock("../services/generation-service.js", () => ({ resolveUserIsPro }))
vi.mock("../queue/generation-queue.js", () => ({ enqueueGeneration }))
vi.mock("../lib/prompt-moderation.js", () => ({ checkPromptSafety }))
vi.mock("../services/media-service.js", async () => {
    const actual = await vi.importActual<typeof import("../services/media-service.js")>(
        "../services/media-service.js",
    )
    return { ...actual, getAvailableCredits, hasExistingJob }
})
vi.mock("../models/user.js", () => ({ UserModel: {} }))
vi.mock("../models/media-upload.js", () => ({ MediaUploadModel: uploadModel }))
vi.mock("../lib/credit-deduction.js", () => ({ updateAndGetUserCredits }))
vi.mock("../lib/replicate.js", () => ({ runReplicate }))
vi.mock("../services/redis-service.js", () => ({ RedisService: class {} }))
vi.mock("../lib/logger.js", () => ({
    createLogger: () => ({ debug: vi.fn(), error: vi.fn(), info: vi.fn() }),
    shortId: (id: string) => id,
}))

const { mediaRoutes } = await import("./media.js")

const LYRIA_COST = 12
const PATH = "/generate/audio/music"

/** Resolves when the handler answers via res.json, rejects when it forwards an error to next. */
function post(req: Record<string, unknown>, path = PATH) {
    const layer = mediaRoutes.stack.find(
        (entry: any) => entry.route?.path === path && entry.route.methods.post,
    )
    if (!layer) throw new Error("Missing route")
    const handles = layer.route!.stack.map((item: any) => item.handle)

    return new Promise<{ statusCode: number; body: unknown }>((resolve, reject) => {
        const res = {
            statusCode: 0,
            body: undefined as unknown,
            status(code: number) {
                this.statusCode = code
                return this
            },
            json(data: unknown) {
                this.body = data
                resolve(this)
                return this
            },
        }
        let index = 0
        const next = (err?: unknown) => {
            if (err) {
                reject(err)
                return
            }
            handles[index++]?.(req, res, next)
        }
        next()
    })
}

const validBody = {
    jobId: "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10",
    modelKey: "LYRIA_2",
    prompt: "calm piano",
}
const authed = (body: unknown) => ({ auth: { userId: "user_1" }, body })

beforeEach(() => {
    flagStates.mockResolvedValue(ALL_ON)
})

describe("POST /generate/audio/music", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        checkPromptSafety.mockResolvedValue({ safe: true })
        getAvailableCredits.mockResolvedValue(100)
        hasExistingJob.mockResolvedValue(false)
        resolveUserIsPro.mockResolvedValue(false)
        enqueueGeneration.mockResolvedValue(undefined)
    })

    it("accepts a valid request and enqueues a music job stamped with the session user", async () => {
        const res = await post(authed({ ...validBody, negativePrompt: "drums", seed: 4 }))

        expect(res.statusCode).toBe(202)
        expect(res.body).toEqual({
            message: "Processing started",
            status: "processing",
        })
        expect(enqueueGeneration).toHaveBeenCalledTimes(1)
        expect(enqueueGeneration).toHaveBeenCalledWith({
            kind: "music",
            body: {
                prompt: "calm piano",
                negativePrompt: "drums",
                seed: 4,
                jobId: "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10",
                modelKey: "LYRIA_2",
                userId: "user_1",
            },
            isPro: false,
        })
    })

    it("passes the Pro flag through to the queue", async () => {
        resolveUserIsPro.mockResolvedValue(true)

        await post(authed(validBody))

        expect(resolveUserIsPro).toHaveBeenCalledWith("user_1")
        expect(enqueueGeneration.mock.calls[0][0].isPro).toBe(true)
    })

    it("ignores a body userId and never trusts a client credits value", async () => {
        await post(authed({ ...validBody, userId: "attacker" }))

        expect(enqueueGeneration.mock.calls[0][0].body.userId).toBe("user_1")
        expect(hasExistingJob).toHaveBeenCalledWith(
            "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10",
            "user_1",
        )
    })

    it("rejects an unauthenticated request with 401", async () => {
        await expect(post({ auth: undefined, body: validBody })).rejects.toMatchObject({
            statusCode: 401,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects a schema violation with a field-level 400", async () => {
        await expect(post(authed({ ...validBody, prompt: "" }))).rejects.toMatchObject({
            statusCode: 400,
            message: "prompt: Prompt is required",
        })
    })

    it("falls back to a body-level message when the issue has no path", async () => {
        await expect(post(authed(undefined))).rejects.toMatchObject({
            statusCode: 400,
        })
    })

    it("rejects an unknown modelKey with 400", async () => {
        await expect(post(authed({ ...validBody, modelKey: "NOPE" }))).rejects.toMatchObject({
            statusCode: 400,
            message: 'modelKey: unknown model "NOPE"',
        })
    })

    it("rejects a modelKey of another kind with 400", async () => {
        await expect(
            post(authed({ ...validBody, modelKey: "MINIMAX_MUSIC_15" })),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it("rejects a duration for a model without one, with a field-level 400", async () => {
        await expect(post(authed({ ...validBody, durationSec: 10 }))).rejects.toMatchObject({
            statusCode: 400,
            message: expect.stringContaining("durationSec"),
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("drops a field the schema does not declare instead of forwarding it to the queue", async () => {
        const res = await post(authed({ ...validBody, credits: 0 }))

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration.mock.calls[0][0].body).not.toHaveProperty("credits")
    })

    it("moderates the prompt and negative prompt together", async () => {
        await post(authed({ ...validBody, negativePrompt: "drums" }))

        expect(checkPromptSafety).toHaveBeenCalledWith("calm piano\ndrums")
    })

    it("moderates only the prompt when there is no negative prompt", async () => {
        await post(authed(validBody))

        expect(checkPromptSafety).toHaveBeenCalledWith("calm piano")
    })

    it("answers 422 PROMPT_REJECTED and enqueues nothing when moderation fails", async () => {
        checkPromptSafety.mockResolvedValue({ safe: false, reason: "nope" })

        const res = await post(authed(validBody))

        expect(res.statusCode).toBe(422)
        expect(res.body).toEqual({
            code: "PROMPT_REJECTED",
            error: "This text can't be used. Try rephrasing it.",
        })
        expect(getAvailableCredits).not.toHaveBeenCalled()
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("answers 402 with required and available when credits are short", async () => {
        getAvailableCredits.mockResolvedValue(LYRIA_COST - 1)

        const res = await post(authed(validBody))

        expect(res.statusCode).toBe(402)
        expect(res.body).toEqual({
            code: "INSUFFICIENT_CREDITS",
            required: LYRIA_COST,
            available: LYRIA_COST - 1,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("allows a user whose credits exactly cover the cost", async () => {
        getAvailableCredits.mockResolvedValue(LYRIA_COST)

        const res = await post(authed(validBody))

        expect(res.statusCode).toBe(202)
    })

    it("answers 202 without a second enqueue when the same jobId is already queued", async () => {
        hasExistingJob.mockResolvedValue(true)

        const res = await post(authed(validBody))

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects a jobId owned by another user", async () => {
        hasExistingJob.mockRejectedValue(
            Object.assign(new Error("jobId: already in use"), { statusCode: 400 }),
        )

        await expect(post(authed(validBody))).rejects.toMatchObject({
            statusCode: 400,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("propagates an enqueue failure", async () => {
        enqueueGeneration.mockRejectedValue(new Error("redis down"))

        await expect(post(authed(validBody))).rejects.toThrow("redis down")
    })
})

const SONG_PATH = "/generate/audio/song"
const SONG_COST = 30
const songBody = {
    jobId: "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10",
    prompt: "upbeat indie pop",
    lyrics: "[Verse]\nWalking home in the rain",
}
const postSong = (body: unknown, req: Record<string, unknown> = { auth: { userId: "user_1" } }) =>
    post({ ...req, body }, SONG_PATH)

describe("POST /generate/audio/song", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        checkPromptSafety.mockResolvedValue({ safe: true })
        getAvailableCredits.mockResolvedValue(100)
        hasExistingJob.mockResolvedValue(false)
        resolveUserIsPro.mockResolvedValue(false)
        enqueueGeneration.mockResolvedValue(undefined)
    })

    it("accepts a valid body, answers 202 and enqueues a song job for the session user", async () => {
        const res = await postSong(songBody)

        expect(res.statusCode).toBe(202)
        expect(res.body).toEqual({ message: "Processing started", status: "processing" })
        expect(enqueueGeneration).toHaveBeenCalledTimes(1)
        expect(enqueueGeneration).toHaveBeenCalledWith({
            kind: "song",
            body: {
                stylePrompt: "upbeat indie pop",
                lyrics: "[Verse]\nWalking home in the rain",
                jobId: "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10",
                modelKey: "MINIMAX_MUSIC_26",
                userId: "user_1",
            },
            isPro: false,
        })
    })

    it("passes the Pro flag through to the queue", async () => {
        resolveUserIsPro.mockResolvedValue(true)

        await postSong(songBody)

        expect(resolveUserIsPro).toHaveBeenCalledWith("user_1")
        expect(enqueueGeneration.mock.calls[0][0].isPro).toBe(true)
    })

    it("rejects an unauthenticated request with 401", async () => {
        await expect(postSong(songBody, { auth: undefined })).rejects.toMatchObject({
            statusCode: 401,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("ignores a client modelKey, userId and audioFormat", async () => {
        await postSong({
            ...songBody,
            modelKey: "MINIMAX_MUSIC_15",
            userId: "attacker",
            audioFormat: "wav",
        })

        const { body } = enqueueGeneration.mock.calls[0][0]
        expect(body.modelKey).toBe("MINIMAX_MUSIC_26")
        expect(body.userId).toBe("user_1")
        expect(body).not.toHaveProperty("audioFormat")
    })

    it.each([
        ["prompt", { prompt: "123456789" }, "prompt: Style must be at least 10 characters"],
        ["prompt", { prompt: "x".repeat(301) }, "prompt: Style must be at most 300 characters"],
        ["lyrics", { lyrics: "123456789" }, "lyrics: Lyrics must be at least 10 characters"],
        ["lyrics", { lyrics: "x".repeat(3001) }, "lyrics: Lyrics must be at most 3000 characters"],
        ["lyrics", { lyrics: " ".repeat(10) }, "lyrics: Lyrics must contain at least one line"],
    ])("rejects an out-of-range %s with a field-level 400", async (_field, override, message) => {
        await expect(postSong({ ...songBody, ...override })).rejects.toMatchObject({
            statusCode: 400,
            message,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it.each([
        ["prompt at 10", { prompt: "x".repeat(10) }],
        ["prompt at 300", { prompt: "x".repeat(300) }],
        ["lyrics at 10", { lyrics: "x".repeat(10) }],
        ["lyrics at 3000", { lyrics: "x".repeat(3000) }],
    ])("accepts the boundary %s", async (_name, override) => {
        const res = await postSong({ ...songBody, ...override })

        expect(res.statusCode).toBe(202)
    })

    it("falls back to a body-level message when the body is missing", async () => {
        await expect(postSong(undefined)).rejects.toMatchObject({ statusCode: 400 })
    })

    it("moderates the style and the lyrics together", async () => {
        await postSong(songBody)

        expect(checkPromptSafety).toHaveBeenCalledWith(
            "upbeat indie pop\n[Verse]\nWalking home in the rain",
        )
    })

    it("answers 422 PROMPT_REJECTED and queues nothing when the lyrics fail safety", async () => {
        checkPromptSafety.mockResolvedValue({ safe: false, reason: "nope" })

        const res = await postSong(songBody)

        expect(res.statusCode).toBe(422)
        expect(res.body).toEqual({
            code: "PROMPT_REJECTED",
            error: "This text can't be used. Try rephrasing it.",
        })
        expect(getAvailableCredits).not.toHaveBeenCalled()
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("answers 402 with required and available and queues nothing when credits are short", async () => {
        getAvailableCredits.mockResolvedValue(SONG_COST - 1)

        const res = await postSong(songBody)

        expect(res.statusCode).toBe(402)
        expect(res.body).toEqual({
            code: "INSUFFICIENT_CREDITS",
            required: SONG_COST,
            available: SONG_COST - 1,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("allows a user whose credits exactly cover the cost", async () => {
        getAvailableCredits.mockResolvedValue(SONG_COST)

        const res = await postSong(songBody)

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration).toHaveBeenCalledTimes(1)
    })

    it("answers 202 without a second enqueue when the same jobId is already queued", async () => {
        hasExistingJob.mockResolvedValue(true)

        const res = await postSong(songBody)

        expect(res.statusCode).toBe(202)
        expect(hasExistingJob).toHaveBeenCalledWith(songBody.jobId, "user_1")
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects a jobId owned by another user", async () => {
        hasExistingJob.mockRejectedValue(
            Object.assign(new Error("jobId: already in use"), { statusCode: 400 }),
        )

        await expect(postSong(songBody)).rejects.toMatchObject({ statusCode: 400 })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("propagates an enqueue failure", async () => {
        enqueueGeneration.mockRejectedValue(new Error("redis down"))

        await expect(postSong(songBody)).rejects.toThrow("redis down")
    })
})

const SPEECH_PATH = "/generate/audio/speech"
// 1000 characters on Inworld TTS 2 cost 5 credits (registry rate), independent of the client.
const SPEECH_TEXT_1000 = "a".repeat(1000)
const SPEECH_COST_1000 = 5
const speechBody = {
    jobId: "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10",
    modelKey: "INWORLD_TTS_2",
    text: SPEECH_TEXT_1000,
    voice: "Ashley",
}
const postSpeech = (body: unknown) => post({ auth: { userId: "user_1" }, body }, SPEECH_PATH)

describe("POST /generate/audio/speech", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        checkPromptSafety.mockResolvedValue({ safe: true })
        getAvailableCredits.mockResolvedValue(1000)
        hasExistingJob.mockResolvedValue(false)
        resolveUserIsPro.mockResolvedValue(false)
        enqueueGeneration.mockResolvedValue(undefined)
    })

    it("accepts a valid body, answers 202 and enqueues a speech job without client cost fields", async () => {
        const res = await postSpeech({ ...speechBody, chars: 1, credits: 0, creditCost: 0 })

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration).toHaveBeenCalledTimes(1)
        const { kind, body, isPro } = enqueueGeneration.mock.calls[0][0]
        expect(kind).toBe("speech")
        expect(isPro).toBe(false)
        expect(body).toMatchObject({
            jobId: speechBody.jobId,
            modelKey: "INWORLD_TTS_2",
            text: SPEECH_TEXT_1000,
            userId: "user_1",
        })
        expect(body).not.toHaveProperty("creditCost")
        expect(body).not.toHaveProperty("chars")
    })

    it("rejects an unauthenticated request with 401", async () => {
        await expect(
            post({ auth: undefined, body: speechBody }, SPEECH_PATH),
        ).rejects.toMatchObject({ statusCode: 401 })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("prices the 402 pre-check from the submitted text, not a client-sent count", async () => {
        getAvailableCredits.mockResolvedValue(SPEECH_COST_1000 - 1)

        const res = await postSpeech({ ...speechBody, chars: 1, creditCost: 0 })

        expect(res.statusCode).toBe(402)
        expect(res.body).toEqual({
            code: "INSUFFICIENT_CREDITS",
            required: SPEECH_COST_1000,
            available: SPEECH_COST_1000 - 1,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("allows a user whose credits exactly cover the server-computed cost", async () => {
        getAvailableCredits.mockResolvedValue(SPEECH_COST_1000)

        const res = await postSpeech(speechBody)

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration).toHaveBeenCalledTimes(1)
    })

    it.each([
        ["INWORLD_TTS_2", 2000],
        ["CHATTERBOX_TURBO", 500],
        ["MINIMAX_SPEECH_28_HD", 10000],
    ])("accepts %s text at its %i-character limit", async (modelKey, limit) => {
        const res = await postSpeech({ ...speechBody, modelKey, text: "a".repeat(limit) })

        expect(res.statusCode).toBe(202)
    })

    it.each([
        ["INWORLD_TTS_2", 2000],
        ["CHATTERBOX_TURBO", 500],
        ["MINIMAX_SPEECH_28_HD", 10000],
    ])(
        "rejects %s text one past its %i-character limit with a field-level 400",
        async (modelKey, limit) => {
            await expect(
                postSpeech({ ...speechBody, modelKey, text: "a".repeat(limit + 1) }),
            ).rejects.toMatchObject({
                statusCode: 400,
                message: `text: Text must be at most ${limit} characters for this model`,
            })
            expect(enqueueGeneration).not.toHaveBeenCalled()
        },
    )

    it.each([
        ["empty", ""],
        ["whitespace only", "  \n "],
    ])("rejects %s text with a field-level 400", async (_name, text) => {
        await expect(postSpeech({ ...speechBody, text })).rejects.toMatchObject({
            statusCode: 400,
            message: "text: Text is required",
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects the voice-clone model key with 400", async () => {
        await expect(
            postSpeech({ ...speechBody, modelKey: "MINIMAX_VOICE_CLONE" }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects a non-speech model key with 400", async () => {
        await expect(postSpeech({ ...speechBody, modelKey: "LYRIA_2" })).rejects.toMatchObject({
            statusCode: 400,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("falls back to a body-level 400 when the body is missing", async () => {
        await expect(postSpeech(undefined)).rejects.toMatchObject({ statusCode: 400 })
    })

    it("answers 422 PROMPT_REJECTED and queues nothing when the text fails safety", async () => {
        checkPromptSafety.mockResolvedValue({ safe: false, reason: "nope" })

        const res = await postSpeech(speechBody)

        expect(res.statusCode).toBe(422)
        expect(res.body).toEqual({
            code: "PROMPT_REJECTED",
            error: "This text can't be used. Try rephrasing it.",
        })
        expect(checkPromptSafety).toHaveBeenCalledWith(SPEECH_TEXT_1000)
        expect(getAvailableCredits).not.toHaveBeenCalled()
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("passes the Pro flag through to the queue", async () => {
        resolveUserIsPro.mockResolvedValue(true)

        await postSpeech(speechBody)

        expect(enqueueGeneration.mock.calls[0][0].isPro).toBe(true)
    })

    it("answers 202 without a second enqueue when the same jobId is already queued", async () => {
        hasExistingJob.mockResolvedValue(true)

        const res = await postSpeech(speechBody)

        expect(res.statusCode).toBe(202)
        expect(hasExistingJob).toHaveBeenCalledWith(speechBody.jobId, "user_1")
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("propagates an enqueue failure", async () => {
        enqueueGeneration.mockRejectedValue(new Error("redis down"))

        await expect(postSpeech(speechBody)).rejects.toThrow("redis down")
    })
})

/** Drives the matching route's whole handler chain; settles on json, end or next(err). */
function call(
    method: "get" | "delete" | "post" | "patch",
    path: string,
    req: Record<string, unknown>,
) {
    const layer = mediaRoutes.stack.find(
        (entry: any) => entry.route?.path === path && entry.route.methods[method],
    )
    if (!layer) throw new Error(`Missing route ${method} ${path}`)
    const handles = layer.route!.stack.map((item: any) => item.handle)

    return new Promise<{ statusCode: number; body: unknown; ended: boolean }>((resolve, reject) => {
        const res = {
            statusCode: 200,
            body: undefined as unknown,
            ended: false,
            status(code: number) {
                this.statusCode = code
                return this
            },
            json(data: unknown) {
                this.body = data
                resolve(this)
                return this
            },
            end() {
                this.ended = true
                resolve(this)
                return this
            },
        }
        let index = 0
        const next = (err?: unknown) => {
            if (err) {
                reject(err)
                return
            }
            handles[index++]?.({ params: {}, query: {}, ...req }, res, next)
        }
        next()
    })
}

const LIST = "/media/assets"
const ONE = "/media/assets/:id"
const VERSIONS = "/media/assets/:id/versions"
const session = { auth: { userId: "user_1" } }

const VIDEO_PATH = "/generate/video"
const VIDEO_IMAGE_ID = "665f1f77bcf86cd799439011"
const VIDEO_AUDIO_ID = "665f1f77bcf86cd799439012"
const videoBody = {
    jobId: "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10",
    modelKey: "P_VIDEO",
    prompt: "a fox running through snow",
    durationSec: 5,
    resolution: "720p",
}
// 5s of P_VIDEO at 720p costs 20 credits (registry rate), independent of the client.
const VIDEO_COST_5S_720P = 20
const postVideo = (body: unknown) => post({ auth: { userId: "user_1" }, body }, VIDEO_PATH)
const storedVideoUpload = (overrides: Record<string, unknown> = {}) => ({
    lean: vi.fn().mockResolvedValue({ _id: "u1", url: "https://cdn.invalid/u", ...overrides }),
})

describe("POST /generate/video", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        checkPromptSafety.mockResolvedValue({ safe: true })
        getAvailableCredits.mockResolvedValue(1000)
        hasExistingJob.mockResolvedValue(false)
        resolveUserIsPro.mockResolvedValue(false)
        enqueueGeneration.mockResolvedValue(undefined)
    })

    it("accepts a valid body, answers 202 and enqueues a video job without client cost fields", async () => {
        const res = await postVideo({ ...videoBody, creditCost: 0, credits: 0 })

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration).toHaveBeenCalledTimes(1)
        const { kind, body, isPro } = enqueueGeneration.mock.calls[0][0]
        expect(kind).toBe("video")
        expect(isPro).toBe(false)
        expect(body).toMatchObject({
            jobId: videoBody.jobId,
            modelKey: "P_VIDEO",
            prompt: videoBody.prompt,
            durationSec: 5,
            resolution: "720p",
            userId: "user_1",
        })
        expect(body).not.toHaveProperty("creditCost")
        expect(body).not.toHaveProperty("credits")
    })

    it("passes the pro flag to the queue", async () => {
        resolveUserIsPro.mockResolvedValue(true)

        await postVideo(videoBody)

        expect(enqueueGeneration.mock.calls[0][0].isPro).toBe(true)
    })

    it("rejects an unauthenticated request with 401", async () => {
        await expect(post({ auth: undefined, body: videoBody }, VIDEO_PATH)).rejects.toMatchObject({
            statusCode: 401,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it.each([
        ["P_VIDEO", 1],
        ["P_VIDEO", 20],
        ["WAN_3", 2],
        ["WAN_3", 30],
    ])("accepts %s at its %is duration boundary", async (modelKey, durationSec) => {
        const res = await postVideo({ ...videoBody, modelKey, durationSec })

        expect(res.statusCode).toBe(202)
    })

    it.each([
        ["P_VIDEO", 0, 1, 20],
        ["P_VIDEO", 21, 1, 20],
        ["WAN_3", 1, 2, 30],
        ["WAN_3", 31, 2, 30],
    ])(
        "rejects %s durationSec %i outside its range with a field-level 400",
        async (modelKey, durationSec, min, max) => {
            await expect(postVideo({ ...videoBody, modelKey, durationSec })).rejects.toMatchObject({
                statusCode: 400,
                message: `durationSec: durationSec must be between ${min} and ${max}`,
            })
            expect(enqueueGeneration).not.toHaveBeenCalled()
        },
    )

    it("rejects a non-integer duration with a field-level 400", async () => {
        await expect(postVideo({ ...videoBody, durationSec: 2.5 })).rejects.toMatchObject({
            statusCode: 400,
            message: expect.stringMatching(/^durationSec: /),
        })
    })

    it("rejects a resolution the model does not offer with a field-level 400", async () => {
        await expect(postVideo({ ...videoBody, resolution: "480p" })).rejects.toMatchObject({
            statusCode: 400,
            message: "resolution: resolution must be one of 720p, 1080p",
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects draft on a model without draft pricing", async () => {
        await expect(
            postVideo({ ...videoBody, modelKey: "WAN_3", draft: true }),
        ).rejects.toMatchObject({
            statusCode: 400,
            message: "draft: draft is not available for this model",
        })
    })

    it("rejects an audio attachment on a model without audio input", async () => {
        await expect(
            postVideo({ ...videoBody, modelKey: "WAN_3", audioUploadId: VIDEO_AUDIO_ID }),
        ).rejects.toMatchObject({
            statusCode: 400,
            message: "audioUploadId: audio is not available for this model",
        })
    })

    it("rejects a model the Video studio does not serve", async () => {
        await expect(postVideo({ ...videoBody, modelKey: "LYRIA_2" })).rejects.toMatchObject({
            statusCode: 400,
            message: "modelKey: modelKey must be one of P_VIDEO, WAN_3",
        })
    })

    it("rejects an empty prompt with a field-level 400", async () => {
        await expect(postVideo({ ...videoBody, prompt: "  " })).rejects.toMatchObject({
            statusCode: 400,
            message: "prompt: Prompt is required",
        })
    })

    it("names the body when the request is not an object", async () => {
        await expect(postVideo(undefined)).rejects.toMatchObject({
            statusCode: 400,
            message: expect.any(String),
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("answers 422 for an unsafe prompt and queues nothing", async () => {
        checkPromptSafety.mockResolvedValue({ safe: false })

        const res = await postVideo(videoBody)

        expect(res.statusCode).toBe(422)
        expect(res.body).toMatchObject({ code: "PROMPT_REJECTED" })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("answers 422 before 402 when the prompt is unsafe and credits are short", async () => {
        checkPromptSafety.mockResolvedValue({ safe: false })
        getAvailableCredits.mockResolvedValue(0)

        const res = await postVideo(videoBody)

        expect(res.statusCode).toBe(422)
    })

    it("answers 402 with the server-computed cost before queueing", async () => {
        getAvailableCredits.mockResolvedValue(VIDEO_COST_5S_720P - 1)

        const res = await postVideo({ ...videoBody, creditCost: 0 })

        expect(res.statusCode).toBe(402)
        expect(res.body).toEqual({
            code: "INSUFFICIENT_CREDITS",
            required: VIDEO_COST_5S_720P,
            available: VIDEO_COST_5S_720P - 1,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("allows a user whose credits exactly cover the cost", async () => {
        getAvailableCredits.mockResolvedValue(VIDEO_COST_5S_720P)

        const res = await postVideo(videoBody)

        expect(res.statusCode).toBe(202)
    })

    it("prices the pre-check at the draft rate", async () => {
        getAvailableCredits.mockResolvedValue(4)

        const res = await postVideo({ ...videoBody, draft: true })

        expect(res.statusCode).toBe(402)
        expect(res.body).toMatchObject({ required: 5 })
    })

    it("prices audio-driven runs from the stored audio duration, not the client duration", async () => {
        uploadModel.findOne.mockReturnValue(storedVideoUpload({ durationSec: 10.2 }))
        getAvailableCredits.mockResolvedValue(10)

        const res = await postVideo({ ...videoBody, audioUploadId: VIDEO_AUDIO_ID })

        expect(res.statusCode).toBe(402)
        expect(res.body).toMatchObject({ required: 44, available: 10 })
    })

    it("queues the attachment ids, never URLs", async () => {
        uploadModel.findOne.mockReturnValue(storedVideoUpload())

        await postVideo({ ...videoBody, imageUploadId: VIDEO_IMAGE_ID })

        expect(enqueueGeneration.mock.calls[0][0].body).toMatchObject({
            imageUploadId: VIDEO_IMAGE_ID,
        })
        expect(enqueueGeneration.mock.calls[0][0].body).not.toHaveProperty("imageUrl")
    })

    it("rejects an attachment that is not the caller's before charging or queueing", async () => {
        uploadModel.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(null) })

        await expect(
            postVideo({ ...videoBody, imageUploadId: VIDEO_IMAGE_ID }),
        ).rejects.toMatchObject({
            statusCode: 400,
            message: "imageUploadId: upload not found or expired",
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("answers 202 without queueing a duplicate job id", async () => {
        hasExistingJob.mockResolvedValue(true)

        const res = await postVideo(videoBody)

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })
})

const TOOL_UPLOAD_ID = "665f1f77bcf86cd799439031"
const TOOL_JOB_ID = "5f0c9a52-7a8e-4a1b-9c1d-2f6c1c8e4b10"
const toolUpload = (overrides: Record<string, unknown> = {}) => ({
    lean: vi.fn().mockResolvedValue({ _id: "u1", url: "https://cdn.invalid/u", ...overrides }),
})

describe.each([
    {
        name: "image-watermark",
        kind: "image-watermark",
        modelKey: "IMAGE_WATERMARK",
        purpose: "tool-image",
        stored: {},
        required: 1,
        body: {
            jobId: TOOL_JOB_ID,
            uploadId: TOOL_UPLOAD_ID,
            watermarkText: "(c) Me",
            position: "center",
            scale: 0.2,
            opacity: 0.5,
        },
    },
    {
        name: "video-watermark",
        kind: "video-watermark",
        modelKey: "VIDEO_WATERMARK",
        purpose: "tool-video",
        stored: { durationSec: 60 },
        required: 1,
        body: { jobId: TOOL_JOB_ID, uploadId: TOOL_UPLOAD_ID, watermarkText: "Me", size: 40 },
    },
    {
        name: "autocaption",
        kind: "autocaption",
        modelKey: "AUTOCAPTION",
        purpose: "tool-video",
        // 31s is two started 30s blocks at 11 credits each.
        stored: { durationSec: 31 },
        required: 22,
        body: { jobId: TOOL_JOB_ID, uploadId: TOOL_UPLOAD_ID },
    },
])("POST /generate/tools/$name", ({ name, kind, modelKey, purpose, stored, required, body }) => {
    const path = `/generate/tools/${name}`
    const run = (reqBody: unknown) => post({ auth: { userId: "user_1" }, body: reqBody }, path)

    beforeEach(() => {
        vi.clearAllMocks()
        uploadModel.findOne.mockReturnValue(toolUpload(stored))
        getAvailableCredits.mockResolvedValue(1000)
        hasExistingJob.mockResolvedValue(false)
        resolveUserIsPro.mockResolvedValue(false)
        enqueueGeneration.mockResolvedValue(undefined)
    })

    it("answers 202 and enqueues the job with the server-set model key and no client cost", async () => {
        const res = await run({ ...body, creditCost: 0 })

        expect(res.statusCode).toBe(202)
        const queued = enqueueGeneration.mock.calls[0][0]
        expect(queued.kind).toBe(kind)
        expect(queued.body).toMatchObject({ ...body, modelKey, userId: "user_1" })
        expect(queued.body).not.toHaveProperty("creditCost")
        expect(uploadModel.findOne).toHaveBeenCalledWith(
            expect.objectContaining({ _id: TOOL_UPLOAD_ID, userId: "user_1", purpose }),
        )
    })

    it("overrides a client-sent model key", async () => {
        await run({ ...body, modelKey: "LYRIA_2" })

        expect(enqueueGeneration.mock.calls[0][0].body.modelKey).toBe(modelKey)
    })

    it("rejects an unauthenticated request with 401", async () => {
        await expect(post({ auth: undefined, body }, path)).rejects.toMatchObject({
            statusCode: 401,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects a missing upload id with a field-level 400", async () => {
        await expect(run({ ...body, uploadId: "" })).rejects.toMatchObject({
            statusCode: 400,
            message: expect.stringMatching(/^uploadId: /),
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("rejects an upload that is not the caller's before checking credits", async () => {
        uploadModel.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(null) })

        await expect(run(body)).rejects.toMatchObject({
            statusCode: 400,
            message: "uploadId: upload not found or expired",
        })
        expect(getAvailableCredits).not.toHaveBeenCalled()
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("answers 402 with the server-computed cost and queues nothing", async () => {
        getAvailableCredits.mockResolvedValue(required - 1)

        const res = await run(body)

        expect(res.statusCode).toBe(402)
        expect(res.body).toEqual({
            code: "INSUFFICIENT_CREDITS",
            required,
            available: required - 1,
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("allows a user whose credits exactly cover the cost", async () => {
        getAvailableCredits.mockResolvedValue(required)

        expect((await run(body)).statusCode).toBe(202)
    })

    it("answers 202 without enqueueing again for a job that already exists", async () => {
        hasExistingJob.mockResolvedValue(true)

        const res = await run(body)

        expect(res.statusCode).toBe(202)
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("passes the pro flag to the queue", async () => {
        resolveUserIsPro.mockResolvedValue(true)

        await run(body)

        expect(enqueueGeneration.mock.calls[0][0].isPro).toBe(true)
    })
})

describe("tool route input validation", () => {
    const image = {
        jobId: TOOL_JOB_ID,
        uploadId: TOOL_UPLOAD_ID,
        watermarkText: "Me",
        position: "center",
        scale: 0.2,
        opacity: 0.5,
    }
    const video = { jobId: TOOL_JOB_ID, uploadId: TOOL_UPLOAD_ID, watermarkText: "Me", size: 40 }
    const runImage = (b: unknown) =>
        post({ auth: { userId: "user_1" }, body: b }, "/generate/tools/image-watermark")
    const runVideo = (b: unknown) =>
        post({ auth: { userId: "user_1" }, body: b }, "/generate/tools/video-watermark")

    beforeEach(() => {
        vi.clearAllMocks()
        uploadModel.findOne.mockReturnValue(toolUpload({ durationSec: 60 }))
        getAvailableCredits.mockResolvedValue(1000)
        hasExistingJob.mockResolvedValue(false)
        resolveUserIsPro.mockResolvedValue(false)
        enqueueGeneration.mockResolvedValue(undefined)
    })

    it.each(["", "   "])(
        "rejects blank watermark text %j so the provider default is never sent",
        async (text) => {
            await expect(runImage({ ...image, watermarkText: text })).rejects.toMatchObject({
                statusCode: 400,
                message: expect.stringMatching(/^watermarkText: /),
            })
            await expect(runVideo({ ...video, watermarkText: text })).rejects.toMatchObject({
                statusCode: 400,
            })
            expect(enqueueGeneration).not.toHaveBeenCalled()
        },
    )

    it("accepts image text at 500 characters and rejects 501", async () => {
        expect((await runImage({ ...image, watermarkText: "a".repeat(500) })).statusCode).toBe(202)
        await expect(runImage({ ...image, watermarkText: "a".repeat(501) })).rejects.toMatchObject({
            statusCode: 400,
        })
    })

    it("accepts video text at 100 characters and rejects 101", async () => {
        expect((await runVideo({ ...video, watermarkText: "a".repeat(100) })).statusCode).toBe(202)
        await expect(runVideo({ ...video, watermarkText: "a".repeat(101) })).rejects.toMatchObject({
            statusCode: 400,
        })
    })

    it("rejects an unknown image position", async () => {
        await expect(runImage({ ...image, position: "middle" })).rejects.toMatchObject({
            statusCode: 400,
        })
    })

    it.each([0, 501, 2.5])("rejects video size %s", async (size) => {
        await expect(runVideo({ ...video, size })).rejects.toMatchObject({ statusCode: 400 })
    })

    it("refuses a video over the 120 second cap with the limit copy and queues nothing", async () => {
        uploadModel.findOne.mockReturnValue(toolUpload({ durationSec: 121 }))

        await expect(runVideo(video)).rejects.toMatchObject({
            statusCode: 400,
            message: "uploadId: Videos up to 2 minutes and 100 MB",
        })
        expect(enqueueGeneration).not.toHaveBeenCalled()
    })

    it("refuses a video with no stored duration", async () => {
        uploadModel.findOne.mockReturnValue(toolUpload({ durationSec: undefined }))

        await expect(runVideo(video)).rejects.toMatchObject({ statusCode: 400 })
    })
})

describe("GET /media/assets", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        assets.listMediaAssets.mockResolvedValue({ items: [], nextCursor: null })
    })

    it("lists for the session user with parsed query options", async () => {
        const res = await call("get", LIST, {
            ...session,
            query: { type: "video", cursor: "abc", limit: "5" },
        })

        expect(res.body).toEqual({ items: [], nextCursor: null })
        expect(assets.listMediaAssets).toHaveBeenCalledWith("user_1", {
            type: "video",
            cursor: "abc",
            limit: 5,
            excludeFeatures: [],
        })
    })

    it("passes undefined options when the query is empty", async () => {
        await call("get", LIST, { ...session, query: { cursor: "" } })

        expect(assets.listMediaAssets).toHaveBeenCalledWith("user_1", {
            type: undefined,
            cursor: undefined,
            limit: undefined,
            excludeFeatures: [],
        })
    })

    it("hides library rows whose studio flag is OFF", async () => {
        flagStates.mockResolvedValue({ ...ALL_ON, video: false, "video-watermark": false })
        await call("get", LIST, { ...session, query: {} })

        expect(assets.listMediaAssets).toHaveBeenCalledWith(
            "user_1",
            expect.objectContaining({ excludeFeatures: ["video", "watermark_video"] }),
        )
    })

    it("rejects an unknown type with 400", async () => {
        await expect(
            call("get", LIST, { ...session, query: { type: "document" } }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(assets.listMediaAssets).not.toHaveBeenCalled()
    })

    it("rejects a non-integer limit with 400", async () => {
        await expect(
            call("get", LIST, { ...session, query: { limit: "1.5" } }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it("returns 401 without a session", async () => {
        await expect(call("get", LIST, {})).rejects.toMatchObject({
            statusCode: 401,
        })
    })
})

describe("GET /media/assets/:id", () => {
    beforeEach(() => vi.clearAllMocks())

    it("returns the asset scoped to the session user", async () => {
        assets.getMediaAsset.mockResolvedValue({ id: "a1", feature: "song" })

        const res = await call("get", ONE, { ...session, params: { id: "a1" } })

        expect(res.body).toEqual({ id: "a1", feature: "song" })
        expect(assets.getMediaAsset).toHaveBeenCalledWith("user_1", "a1")
    })

    it("404s an asset whose studio flag is OFF", async () => {
        flagStates.mockResolvedValue({ ...ALL_ON, speech: false })
        assets.getMediaAsset.mockResolvedValue({ id: "a1", feature: "speech" })

        await expect(call("get", ONE, { ...session, params: { id: "a1" } })).rejects.toMatchObject({
            statusCode: 404,
        })
    })

    it("forwards a not-found error from the service", async () => {
        assets.getMediaAsset.mockRejectedValue(Object.assign(new Error("nf"), { statusCode: 404 }))

        await expect(call("get", ONE, { ...session, params: { id: "x" } })).rejects.toMatchObject({
            statusCode: 404,
        })
    })

    it("returns 401 without a session", async () => {
        await expect(call("get", ONE, { params: { id: "a1" } })).rejects.toMatchObject({
            statusCode: 401,
        })
    })
})

describe("DELETE /media/assets/:id", () => {
    beforeEach(() => vi.clearAllMocks())

    it("deletes for the session user and answers 204", async () => {
        assets.deleteMediaAsset.mockResolvedValue(undefined)

        const res = await call("delete", ONE, { ...session, params: { id: "a1" } })

        expect(res.statusCode).toBe(204)
        expect(res.ended).toBe(true)
        expect(assets.deleteMediaAsset).toHaveBeenCalledWith("user_1", "a1")
    })

    it("returns 401 without a session and deletes nothing", async () => {
        await expect(call("delete", ONE, { params: { id: "a1" } })).rejects.toMatchObject({
            statusCode: 401,
        })
        expect(assets.deleteMediaAsset).not.toHaveBeenCalled()
    })
})

describe("GET /media/assets filters", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        assets.listMediaAssets.mockResolvedValue({ items: [], nextCursor: null })
    })

    it("passes feature, trimmed q, sort and favorite to the service", async () => {
        await call("get", LIST, {
            ...session,
            query: { feature: "music", q: "  calm  ", sort: "favorites", favorite: "true" },
        })

        expect(assets.listMediaAssets).toHaveBeenCalledWith(
            "user_1",
            expect.objectContaining({
                feature: "music",
                q: "calm",
                sort: "favorites",
                favorite: true,
            }),
        )
    })

    it.each([
        ["an unknown feature", { feature: "bogus" }],
        ["an empty q", { q: "   " }],
        ["an over-long q", { q: "x".repeat(101) }],
        ["an unknown sort", { sort: "random" }],
        ["favorite other than true", { favorite: "false" }],
    ])("rejects %s with 400", async (_name, query) => {
        await expect(call("get", LIST, { ...session, query })).rejects.toMatchObject({
            statusCode: 400,
        })
        expect(assets.listMediaAssets).not.toHaveBeenCalled()
    })
})

/** Library management is free and never reaches a provider. */
function expectNoCreditOrProviderCall() {
    expect(getAvailableCredits).not.toHaveBeenCalled()
    expect(updateAndGetUserCredits).not.toHaveBeenCalled()
    expect(runReplicate).not.toHaveBeenCalled()
}

describe("PATCH /media/assets/:id", () => {
    beforeEach(() => vi.clearAllMocks())

    it("renames with a trimmed title for the session user", async () => {
        assets.updateMediaAsset.mockResolvedValue({ id: "a1", title: "New" })

        const res = await call("patch", ONE, {
            ...session,
            params: { id: "a1" },
            body: { title: "  New  " },
        })

        expect(res.body).toEqual({ id: "a1", title: "New" })
        expect(assets.updateMediaAsset).toHaveBeenCalledWith("user_1", "a1", { title: "New" })
        expectNoCreditOrProviderCall()
    })

    it("favorites without a title", async () => {
        assets.updateMediaAsset.mockResolvedValue({ id: "a1", favorite: true })

        await call("patch", ONE, { ...session, params: { id: "a1" }, body: { favorite: true } })

        expect(assets.updateMediaAsset).toHaveBeenCalledWith("user_1", "a1", { favorite: true })
        expectNoCreditOrProviderCall()
    })

    it.each([
        ["an empty body", {}],
        ["a blank title", { title: "   " }],
        ["a title over 120 characters", { title: "t".repeat(121) }],
        ["a non-boolean favorite", { favorite: "yes" }],
    ])("rejects %s with 400 and updates nothing", async (_name, body) => {
        await expect(
            call("patch", ONE, { ...session, params: { id: "a1" }, body }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(assets.updateMediaAsset).not.toHaveBeenCalled()
    })

    it("forwards a not-found error for a foreign asset", async () => {
        assets.updateMediaAsset.mockRejectedValue(
            Object.assign(new Error("nf"), { statusCode: 404 }),
        )

        await expect(
            call("patch", ONE, { ...session, params: { id: "x" }, body: { favorite: true } }),
        ).rejects.toMatchObject({ statusCode: 404 })
    })

    it("returns 401 without a session", async () => {
        await expect(
            call("patch", ONE, { params: { id: "a1" }, body: { favorite: true } }),
        ).rejects.toMatchObject({ statusCode: 401 })
        expect(assets.updateMediaAsset).not.toHaveBeenCalled()
    })
})

describe("POST /media/assets/delete", () => {
    const BULK = "/media/assets/delete"
    beforeEach(() => vi.clearAllMocks())

    it("returns per-id results for the session user", async () => {
        const results = [
            { id: "a1", status: "deleted", cloudinaryFailed: false },
            { id: "a2", status: "not_found", cloudinaryFailed: false },
        ]
        assets.deleteMediaAssets.mockResolvedValue({ results })

        const res = await call("post", BULK, { ...session, body: { ids: ["a1", "a2"] } })

        expect(res.body).toEqual({ results })
        expect(assets.deleteMediaAssets).toHaveBeenCalledWith("user_1", ["a1", "a2"])
        expectNoCreditOrProviderCall()
    })

    it("accepts exactly 100 ids", async () => {
        assets.deleteMediaAssets.mockResolvedValue({ results: [] })
        const ids = Array.from({ length: 100 }, (_, i) => `id${i}`)

        await call("post", BULK, { ...session, body: { ids } })

        expect(assets.deleteMediaAssets).toHaveBeenCalledWith("user_1", ids)
    })

    it.each([
        ["101 ids", { ids: Array.from({ length: 101 }, (_, i) => `id${i}`) }],
        ["no ids", { ids: [] }],
        ["a missing ids field", {}],
        ["an empty id", { ids: [""] }],
        ["non-string ids", { ids: [1] }],
    ])("rejects %s with 400 and deletes nothing", async (_name, body) => {
        await expect(call("post", BULK, { ...session, body })).rejects.toMatchObject({
            statusCode: 400,
        })
        expect(assets.deleteMediaAssets).not.toHaveBeenCalled()
    })

    it("returns 401 without a session", async () => {
        await expect(call("post", BULK, { body: { ids: ["a1"] } })).rejects.toMatchObject({
            statusCode: 401,
        })
        expect(assets.deleteMediaAssets).not.toHaveBeenCalled()
    })
})

describe("POST /media/assets/:id/versions", () => {
    beforeEach(() => vi.clearAllMocks())

    it("creates a version from the uploaded buffer and answers 201", async () => {
        assets.createVersion.mockResolvedValue({ id: "v1" })
        const buffer = Buffer.from("ID3 audio")

        const res = await call("post", VERSIONS, {
            ...session,
            params: { id: "a1" },
            file: { buffer },
        })

        expect(res.statusCode).toBe(201)
        expect(res.body).toEqual({ id: "v1" })
        expect(assets.createVersion).toHaveBeenCalledWith("user_1", "a1", buffer)
    })

    it("rejects a missing file with 400", async () => {
        await expect(
            call("post", VERSIONS, { ...session, params: { id: "a1" } }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(assets.createVersion).not.toHaveBeenCalled()
    })

    it("rejects a file whose bytes are not audio or video with 400", async () => {
        await expect(
            call("post", VERSIONS, {
                ...session,
                params: { id: "a1" },
                file: { buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
            }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(assets.createVersion).not.toHaveBeenCalled()
    })

    it("returns 401 without a session", async () => {
        await expect(
            call("post", VERSIONS, {
                params: { id: "a1" },
                file: { buffer: Buffer.from("x") },
            }),
        ).rejects.toMatchObject({ statusCode: 401 })
    })

    it("caps uploads at 50 MB in memory", () => {
        expect(multerOptions.current.limits.fileSize).toBe(50 * 1024 * 1024)
        expect(multerOptions.current.storage).toBe("memory")
    })

    it.each(["audio/mpeg", "video/mp4"])("accepts %s files", (mimetype) => {
        const cb = vi.fn()

        multerOptions.current.fileFilter({}, { mimetype }, cb)

        expect(cb).toHaveBeenCalledWith(null, true)
    })

    it("rejects other file types with a 400 error", () => {
        const cb = vi.fn()

        multerOptions.current.fileFilter({}, { mimetype: "image/png" }, cb)

        expect(cb.mock.calls[0][0]).toMatchObject({ statusCode: 400 })
    })
})

describe("POST /media/uploads", () => {
    const UPLOADS = "/media/uploads"
    const file = { buffer: Buffer.from("x"), size: 1, originalname: "a.mp3" }
    const dto = {
        uploadId: "up_1",
        url: "https://cdn.test/a.mp3",
        mime: "audio/mpeg",
        bytes: 1,
    }

    beforeEach(() => {
        vi.clearAllMocks()
        uploads.rateLimited.mockImplementation((next: () => void) => next())
        uploads.parse.mockImplementation((_req: unknown, _res: unknown, cb: () => void) => cb())
        uploads.mapUploadError.mockImplementation((err: unknown) => err)
        uploads.createMediaUpload.mockResolvedValue(dto)
        uploads.removeTempFile.mockResolvedValue(undefined)
    })

    const upload = (req: Record<string, unknown> = {}) =>
        call("post", UPLOADS, {
            ...session,
            query: { purpose: "voice-sample" },
            body: {},
            file,
            ...req,
        })

    it("creates the upload for the session user and answers 201 with the DTO", async () => {
        const res = await upload()

        expect(res.statusCode).toBe(201)
        expect(res.body).toEqual(dto)
        expect(uploads.createMediaUpload).toHaveBeenCalledWith({
            userId: "user_1",
            purpose: "voice-sample",
            file,
        })
    })

    it.each([
        ["voice-sample", "audio"],
        ["video-image", "image"],
        ["tool-video", "video"],
    ])(
        "parses a %s upload with the %s multer instance on the file field",
        async (purpose, kind) => {
            await upload({ query: { purpose } })

            expect(uploads.singleField).toHaveBeenCalledWith(kind, "file")
        },
    )

    it("removes the temp file after a successful upload", async () => {
        await upload()

        expect(uploads.removeTempFile).toHaveBeenCalledWith(file)
    })

    it("removes the temp file even when creating the upload fails", async () => {
        uploads.createMediaUpload.mockRejectedValue(new Error("cloud down"))

        await expect(upload()).rejects.toThrow("cloud down")

        expect(uploads.removeTempFile).toHaveBeenCalledWith(file)
    })

    it("rejects a missing file with 400", async () => {
        await expect(upload({ file: undefined })).rejects.toMatchObject({
            statusCode: 400,
            message: "file: required",
        })

        expect(uploads.createMediaUpload).not.toHaveBeenCalled()
    })

    it.each([[undefined], ["not-a-purpose"], ["constructor"]])(
        "rejects purpose %s with 400 before parsing",
        async (purpose) => {
            await expect(upload({ query: { purpose } })).rejects.toMatchObject({
                statusCode: 400,
            })

            expect(uploads.parse).not.toHaveBeenCalled()
            expect(uploads.createMediaUpload).not.toHaveBeenCalled()
        },
    )

    it("returns 401 without a session and creates nothing", async () => {
        await expect(
            call("post", UPLOADS, { query: { purpose: "voice-sample" } }),
        ).rejects.toMatchObject({
            statusCode: 401,
        })

        expect(uploads.createMediaUpload).not.toHaveBeenCalled()
    })

    it("stops at the rate limiter when the limit is hit", async () => {
        const limited = Object.assign(new Error("Too many"), { statusCode: 429 })
        uploads.rateLimited.mockImplementation((next: (e: unknown) => void) => next(limited))

        await expect(upload()).rejects.toBe(limited)

        expect(uploads.parse).not.toHaveBeenCalled()
    })

    it("forwards a multer failure after mapping it", async () => {
        const raw = new Error("raw multer")
        const mapped = Object.assign(new Error("File must be under 20 MB"), {
            statusCode: 413,
        })
        uploads.parse.mockImplementation((_r: unknown, _s: unknown, cb: (e: unknown) => void) =>
            cb(raw),
        )
        uploads.mapUploadError.mockReturnValue(mapped)

        await expect(upload()).rejects.toBe(mapped)

        expect(uploads.mapUploadError).toHaveBeenCalledWith(raw, "voice-sample")
        expect(uploads.createMediaUpload).not.toHaveBeenCalled()
    })

    it("accepts a form purpose that agrees with the query purpose", async () => {
        const res = await upload({ body: { purpose: "voice-sample" } })

        expect(res.statusCode).toBe(201)
    })

    it("rejects a form purpose that disagrees with the query purpose", async () => {
        await expect(upload({ body: { purpose: "tool-video" } })).rejects.toMatchObject({
            statusCode: 400,
            message: "purpose: does not match the upload request",
        })

        expect(uploads.createMediaUpload).not.toHaveBeenCalled()
    })

    it("removes the spooled temp file when the form purpose disagrees", async () => {
        const file = { path: "/tmp/spooled.mp4" }

        await expect(upload({ body: { purpose: "tool-video" }, file })).rejects.toMatchObject({
            statusCode: 400,
        })

        expect(uploads.removeTempFile).toHaveBeenCalledWith(file)
    })

    it("tolerates a missing body when the parser leaves none", async () => {
        const res = await upload({ body: undefined })

        expect(res.statusCode).toBe(201)
    })
})

describe("flag gating", () => {
    it("applies one requireFlag per paid studio route, each with its own flag", () => {
        expect([...requireFlagKeys].sort()).toEqual(
            [
                "autocaption",
                "image-watermark",
                "music",
                "song",
                "speech",
                "video",
                "video-watermark",
            ].sort(),
        )
    })
})
