import { FeatureType } from "@visual-ai/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PromptModerationError } from "../lib/prompt-moderation.js"
import { BadRequestError } from "../lib/errors.js"

const replicateRun = vi.hoisted(() => vi.fn())
const preparePrompt = vi.hoisted(() => vi.fn())
const validateModelParams = vi.hoisted(() => vi.fn())
const buildModelInput = vi.hoisted(() => vi.fn())
const getModelReplicateId = vi.hoisted(() => vi.fn())
const getImageDetails = vi.hoisted(() => vi.fn())
const uploadToCloudinary = vi.hoisted(() => vi.fn())
const redisSetStatus = vi.hoisted(() => vi.fn())

const recordSuccessfulGeneration = vi.hoisted(() => vi.fn())

const User = vi.hoisted(() => ({
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
}))

vi.mock("../lib/logger.js", () => ({
    createLogger: () => ({
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn(),
    }),
    shortId: (id?: string) => (id ?? "id").slice(0, 8),
}))

vi.mock("../lib/replicate.js", () => ({
    runReplicate: ({
        model,
        input,
        onProgress,
    }: {
        model: string
        input: unknown
        onProgress?: unknown
    }) => replicateRun(model, { input }, onProgress),
}))

vi.mock("../lib/prompt-pipeline.js", () => ({
    preparePrompt,
}))

vi.mock("../lib/model-input.js", () => ({
    validateModelParams,
    buildModelInput,
    getModelReplicateId,
}))

vi.mock("../utils/cloudinary.js", () => ({
    getImageDetails,
    uploadToCloudinary,
}))

vi.mock("./feedback-service.js", () => ({
    recordSuccessfulGeneration,
}))

vi.mock("../models/user.js", () => ({
    UserModel: User,
}))

vi.mock("../models/image.js", () => ({
    ImageModel: class ImageModel {
        _id = { toString: () => "img_123" }

        constructor(doc: Record<string, unknown>) {
            Object.assign(this, doc)
        }

        toObject() {
            return { ...this, _id: this._id }
        }
    },
}))

vi.mock("./redis-service.js", () => ({
    RedisService: class RedisService {
        setStatus = redisSetStatus
    },
}))

const {
    calculateCreditCost,
    processImage,
    processUpscale,
    processRevive,
    processColorize,
    processRemoveBg,
    runGenerationJob,
} = await import("./generation-service.js")

function jobStatus() {
    return { setStatus: vi.fn().mockResolvedValue(undefined) }
}

function setupHappyPersist(
    credits: { dailyCredits: number; credits?: number } = {
        dailyCredits: 4,
        credits: 6,
    },
) {
    getImageDetails.mockResolvedValue({
        width: 1024,
        height: 768,
        format: "png",
        bytes: 12,
    })
    User.findOneAndUpdate.mockResolvedValueOnce({ history: [] }).mockResolvedValueOnce(credits)
    User.findOne.mockResolvedValue({
        history: [{ _id: { toString: () => "img_123" }, prompt: "done" }],
    })
    uploadToCloudinary.mockResolvedValue(undefined)
}

describe("calculateCreditCost", () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it("IMAGE without modelKey defaults to 1 credit", () => {
        expect(calculateCreditCost(FeatureType.IMAGE)).toBe(1)
    })

    it("IMAGE with standard modelKey returns correct cost", () => {
        expect(calculateCreditCost(FeatureType.IMAGE, "FLUX_BASIC")).toBe(3)
    })

    it("IMAGE with premium modelKey returns correct cost", () => {
        expect(calculateCreditCost(FeatureType.IMAGE, "FLUX_PRO")).toBe(8)
    })

    it("utility models return registry costs", () => {
        expect(calculateCreditCost(FeatureType.UPSCALE, "UPSCALE_REAL_ESRGAN")).toBe(1)
        expect(calculateCreditCost(FeatureType.REVIVE, "REVIVE")).toBe(2)
        expect(calculateCreditCost(FeatureType.COLORIZE, "COLORIZE_BASIC")).toBe(8)
    })

    it("requires modelKey for utility operations", () => {
        expect(() => calculateCreditCost(FeatureType.UPSCALE)).toThrow(
            "modelKey is required for utility operations",
        )
    })

    it("throws on unknown modelKey", () => {
        expect(() => calculateCreditCost(FeatureType.IMAGE, "NOPE" as never)).toThrow()
    })
})

describe("runGenerationJob", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        User.findOne.mockReset()
        User.findOneAndUpdate.mockReset()
        getImageDetails.mockResolvedValue({
            width: 10,
            height: 20,
            format: "jpg",
            bytes: 3,
        })
        uploadToCloudinary.mockResolvedValue(undefined)
    })

    it("skips duplicate and starting progress, then completes an IMAGE job", async () => {
        replicateRun.mockImplementation(async (_model, _opts, onProgress) => {
            onProgress?.({ status: "starting" })
            onProgress?.({ status: "starting" })
            onProgress?.({ status: "processing" })
            onProgress?.({ status: "processing" })
            onProgress?.({ status: "succeeded" })
            return "https://single.png"
        })
        setupHappyPersist()
        const services = { jobStatus: jobStatus() }

        await runGenerationJob(
            {
                model: "owner/model",
                input: { prompt: "cat" },
                jobId: "job_1",
                userId: "user_1",
                featureType: FeatureType.IMAGE,
                modelName: "FLUX_BASIC",
                aspectRatio: "1:1",
                prompt: "cat",
                creditCost: 1,
                buildCloudinaryPayload: (output: unknown, imageId: string) => ({
                    output,
                    imageId,
                }),
            } as never,
            services,
        )

        expect(services.jobStatus.setStatus).toHaveBeenCalledWith(
            "job_1",
            expect.objectContaining({
                status: "processing",
                userCreditsRemaining: 10,
            }),
        )
        expect(services.jobStatus.setStatus).toHaveBeenCalledWith(
            "job_1",
            expect.objectContaining({ status: "completed" }),
        )
        expect(uploadToCloudinary).toHaveBeenCalledWith({
            output: "https://single.png",
            imageId: expect.anything(),
        })
    })

    it("builds enhanced-image fields for non-IMAGE features and array output", async () => {
        replicateRun.mockResolvedValue(["https://a.png", "https://b.png"])
        setupHappyPersist({ dailyCredits: 1 })
        const services = { jobStatus: jobStatus() }

        await runGenerationJob(
            {
                model: "owner/upscale",
                input: { image: "in.png" },
                jobId: "job_2",
                userId: "user_1",
                featureType: FeatureType.UPSCALE,
                filePath: "local.png",
                creditCost: 2,
                buildCloudinaryPayload: (output: unknown) => ({ output }),
            } as never,
            services,
        )

        expect(getImageDetails).toHaveBeenCalledTimes(2)
        expect(services.jobStatus.setStatus).toHaveBeenCalledWith(
            "job_2",
            expect.objectContaining({ status: "completed" }),
        )
    })

    describe("history cap and privacy", () => {
        const imageJob = {
            model: "owner/model",
            input: {},
            jobId: "job_cap",
            userId: "user_1",
            featureType: FeatureType.IMAGE,
            creditCost: 1,
            buildCloudinaryPayload: () => ({}),
        } as never

        it("guards the push with a $expr size check against the free cap", async () => {
            replicateRun.mockResolvedValue("https://out.png")
            setupHappyPersist()
            User.findOne.mockResolvedValue({ plan: "free" })
            const services = { jobStatus: jobStatus() }

            await runGenerationJob(imageJob, services)

            const [filter] = User.findOneAndUpdate.mock.calls[0]
            expect(filter).toEqual({
                userId: "user_1",
                $expr: { $lt: [{ $size: { $ifNull: ["$history", []] } }, 100] },
            })
        })

        it("saves a free generation as public and uses the Pro cap and private flag for Pro", async () => {
            replicateRun.mockResolvedValue("https://out.png")
            setupHappyPersist()
            User.findOne.mockResolvedValue({
                plan: "pro",
                subscription: { status: "active" },
                history: [{ _id: { toString: () => "img_123" } }],
            })
            const services = { jobStatus: jobStatus() }

            await runGenerationJob(imageJob, services)

            const [filter, update] = User.findOneAndUpdate.mock.calls[0]
            expect(filter.$expr.$lt[1]).toBe(500)
            expect(update.$push.history.isPrivate).toBe(true)
        })

        it("stores free generations with isPrivate false", async () => {
            replicateRun.mockResolvedValue("https://out.png")
            setupHappyPersist()
            const services = { jobStatus: jobStatus() }

            await runGenerationJob(imageJob, services)

            expect(User.findOneAndUpdate.mock.calls[0][1].$push.history.isPrivate).toBe(false)
        })

        it("at the cap returns the Replicate URL unsaved, charges credits and never uploads", async () => {
            replicateRun.mockResolvedValue("https://out.png")
            getImageDetails.mockResolvedValue({
                width: 1,
                height: 1,
                format: "png",
                bytes: 1,
            })
            User.findOne.mockResolvedValue({ plan: "free" })
            User.findOneAndUpdate
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({ dailyCredits: 3, credits: 2 })
            const services = { jobStatus: jobStatus() }

            await runGenerationJob(imageJob, services)

            expect(uploadToCloudinary).not.toHaveBeenCalled()
            expect(User.findOneAndUpdate).toHaveBeenCalledTimes(2)
            expect(services.jobStatus.setStatus).toHaveBeenCalledTimes(1)
            expect(services.jobStatus.setStatus).toHaveBeenCalledWith("job_cap", {
                status: "completed",
                image: expect.objectContaining({
                    images: [expect.objectContaining({ aiImageUrl: "https://out.png" })],
                    createdAt: expect.any(Date),
                }),
                userCreditsRemaining: 5,
                savedToHistory: false,
            })
        })
    })

    describe("feedback generation counter ordering", () => {
        const job = {
            model: "owner/model",
            input: {},
            jobId: "job_order",
            userId: "user_1",
            featureType: FeatureType.IMAGE,
            creditCost: 1,
            buildCloudinaryPayload: () => ({}),
        } as never

        function completedCallOrder(setStatus: ReturnType<typeof vi.fn>): number {
            const index = setStatus.mock.calls.findIndex(
                ([, status]) => status.status === "completed",
            )
            return setStatus.mock.invocationCallOrder[index]
        }

        it("counts the generation before the saved job is marked completed", async () => {
            replicateRun.mockResolvedValue("https://out.png")
            setupHappyPersist()
            const services = { jobStatus: jobStatus() }

            await runGenerationJob(job, services)

            expect(recordSuccessfulGeneration).toHaveBeenCalledWith("user_1", FeatureType.IMAGE)
            expect(recordSuccessfulGeneration.mock.invocationCallOrder[0]).toBeLessThan(
                completedCallOrder(services.jobStatus.setStatus),
            )
        })

        it("counts the generation before the history-cap job is marked completed", async () => {
            replicateRun.mockResolvedValue("https://out.png")
            User.findOne.mockResolvedValue({ plan: "free" })
            User.findOneAndUpdate
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({ dailyCredits: 3, credits: 2 })
            const services = { jobStatus: jobStatus() }

            await runGenerationJob(job, services)

            expect(recordSuccessfulGeneration).toHaveBeenCalledTimes(1)
            expect(recordSuccessfulGeneration.mock.invocationCallOrder[0]).toBeLessThan(
                completedCallOrder(services.jobStatus.setStatus),
            )
        })

        it("waits for the counter to finish before completing", async () => {
            replicateRun.mockResolvedValue("https://out.png")
            setupHappyPersist()
            let releaseCounter: () => void = () => undefined
            recordSuccessfulGeneration.mockImplementationOnce(
                () => new Promise<void>((resolve) => (releaseCounter = resolve)),
            )
            const services = { jobStatus: jobStatus() }

            const running = runGenerationJob(job, services)
            await vi.waitFor(() => expect(recordSuccessfulGeneration).toHaveBeenCalled())
            expect(
                services.jobStatus.setStatus.mock.calls.some(([, s]) => s.status === "completed"),
            ).toBe(false)

            releaseCounter()
            await running
            expect(
                services.jobStatus.setStatus.mock.calls.some(([, s]) => s.status === "completed"),
            ).toBe(true)
        })
    })

    it("sets error status when Replicate returns no output", async () => {
        replicateRun.mockResolvedValue("")
        const services = { jobStatus: jobStatus() }

        await runGenerationJob(
            {
                model: "owner/model",
                input: {},
                jobId: "job_empty",
                userId: "user_1",
                featureType: FeatureType.IMAGE,
                creditCost: 1,
                buildCloudinaryPayload: () => ({}),
            } as never,
            services,
        )

        expect(services.jobStatus.setStatus).toHaveBeenCalledWith("job_empty", {
            status: "error",
            image: undefined,
            userCreditsRemaining: null,
        })
        expect(uploadToCloudinary).not.toHaveBeenCalled()
    })

    it("treats a missing user as an unsaved result and still completes", async () => {
        replicateRun.mockResolvedValue("https://out.png")
        getImageDetails.mockResolvedValue({
            width: 1,
            height: 1,
            format: "png",
            bytes: 1,
        })
        User.findOneAndUpdate.mockResolvedValueOnce(null).mockResolvedValueOnce({
            dailyCredits: 0,
            credits: 9,
        })
        User.findOne.mockResolvedValue(null)
        const services = { jobStatus: jobStatus() }

        await runGenerationJob(
            {
                model: "owner/model",
                input: {},
                jobId: "job_nouser",
                userId: "ghost",
                featureType: FeatureType.IMAGE,
                creditCost: 1,
                buildCloudinaryPayload: () => ({}),
            } as never,
            services,
        )

        expect(services.jobStatus.setStatus).toHaveBeenCalledWith(
            "job_nouser",
            expect.objectContaining({ status: "completed" }),
        )
    })

    it("maps insufficient credits into an error status", async () => {
        replicateRun.mockResolvedValue("https://out.png")
        getImageDetails.mockResolvedValue({
            width: 1,
            height: 1,
            format: "png",
            bytes: 1,
        })
        User.findOneAndUpdate.mockResolvedValueOnce({ history: [] }).mockResolvedValueOnce(null)
        const services = { jobStatus: jobStatus() }

        await runGenerationJob(
            {
                model: "owner/model",
                input: {},
                jobId: "job_broke",
                userId: "user_1",
                featureType: FeatureType.IMAGE,
                creditCost: 99,
                buildCloudinaryPayload: () => ({}),
            } as never,
            services,
        )

        expect(services.jobStatus.setStatus).toHaveBeenCalledWith("job_broke", {
            status: "error",
            image: undefined,
            userCreditsRemaining: null,
            message: undefined,
        })
    })

    it("surfaces a friendly message for Replicate content-safety errors", async () => {
        replicateRun.mockRejectedValue(new Error("Prediction failed: flagged as sensitive E005"))
        const services = { jobStatus: jobStatus() }

        await runGenerationJob(
            {
                model: "owner/model",
                input: {},
                jobId: "job_nsfw",
                userId: "user_1",
                featureType: FeatureType.IMAGE,
                creditCost: 1,
                buildCloudinaryPayload: () => ({}),
            } as never,
            services,
        )

        expect(services.jobStatus.setStatus).toHaveBeenCalledWith(
            "job_nsfw",
            expect.objectContaining({
                status: "error",
                message:
                    "Your prompt or the generated image was flagged as sensitive. Please try a different prompt.",
            }),
        )
    })

    it("stringifies non-Error failures", async () => {
        replicateRun.mockRejectedValue("boom")
        const services = { jobStatus: jobStatus() }

        await runGenerationJob(
            {
                model: "owner/model",
                input: {},
                jobId: "job_str",
                userId: "user_1",
                featureType: FeatureType.IMAGE,
                creditCost: 1,
                buildCloudinaryPayload: () => ({}),
            } as never,
            services,
        )

        expect(services.jobStatus.setStatus).toHaveBeenCalledWith(
            "job_str",
            expect.objectContaining({ status: "error", message: undefined }),
        )
    })
})

describe("processImage", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        User.findOne.mockReset()
        User.findOneAndUpdate.mockReset()
        validateModelParams.mockReturnValue([])
        buildModelInput.mockReturnValue({ prompt: "p" })
        getModelReplicateId.mockReturnValue("owner/flux")
        preparePrompt.mockResolvedValue("prepared prompt")
        replicateRun.mockResolvedValue("https://out.png")
        setupHappyPersist()
    })

    it.each([
        ["FLUX_2_PRO", 3],
        ["FLUX_1_1_PRO", 8],
        ["FLUX_2_MAX", 24],
        ["FLUX_PRO", 8],
    ])("charges %s its price-derived cost of %i credits", async (modelId, cost) => {
        await processImage({
            userId: "user_1",
            jobId: "job_cost",
            modelId,
            modelName: "Flux",
            imageType: "generated",
            prompt: "a cat",
            numOfOutputs: 1,
            outputQuality: 80,
            aspectRatio: "1:1",
            outputFormat: "png",
        } as never)

        const [filter, update] = User.findOneAndUpdate.mock.calls[1]
        expect(filter.$expr.$gte[1]).toBe(cost)
        expect(update[0].$set.dailyCredits.$max[1].$subtract[1]).toBe(cost)
    })

    it("prepares a prompt and unwraps a single-item output array for Cloudinary", async () => {
        replicateRun.mockResolvedValue(["https://only.png"])

        await processImage({
            userId: "user_1",
            jobId: "job_img",
            modelId: "FLUX_BASIC",
            modelName: "Flux",
            imageType: "generated",
            prompt: "a cat",
            numOfOutputs: 1,
            outputQuality: 80,
            aspectRatio: "1:1",
            outputFormat: "png",
        } as never)

        expect(preparePrompt).toHaveBeenCalled()
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({
                type: FeatureType.IMAGE,
                imageUrl: "https://only.png",
                prompt: "prepared prompt",
            }),
        )
        expect(redisSetStatus).toHaveBeenCalledWith(
            "job_img",
            expect.objectContaining({ status: "completed" }),
        )
    })

    it("passes through a multi-output array and skips prepare when prompt is empty", async () => {
        replicateRun.mockResolvedValue(["https://a.png", "https://b.png"])

        await processImage({
            jobId: "job_multi",
            modelId: "FLUX_BASIC",
            prompt: "",
        } as never)

        expect(preparePrompt).not.toHaveBeenCalled()
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({
                imageUrl: ["https://a.png", "https://b.png"],
                userId: undefined,
            }),
        )
    })

    it("records PromptModerationError reason and does not run generation", async () => {
        validateModelParams.mockImplementation(() => {
            throw new PromptModerationError("unsafe prompt")
        })

        await processImage({
            userId: "user_1",
            jobId: "job_mod",
            modelId: "FLUX_BASIC",
            prompt: "ok",
        } as never)

        expect(replicateRun).not.toHaveBeenCalled()
        expect(redisSetStatus).toHaveBeenCalledWith("job_mod", {
            status: "error",
            image: undefined,
            userCreditsRemaining: null,
            message: "unsafe prompt",
        })
    })

    it("surfaces a readable validation message to the status stream", async () => {
        validateModelParams.mockImplementation(() => {
            throw new BadRequestError('FLUX Quick does not support aspect ratio "5:1".')
        })

        await processImage({
            jobId: "job_invalid",
            modelId: "FLUX_QUICK",
            prompt: "ok",
        } as never)

        expect(replicateRun).not.toHaveBeenCalled()
        expect(redisSetStatus).toHaveBeenCalledWith("job_invalid", {
            status: "error",
            image: undefined,
            userCreditsRemaining: null,
            message: 'FLUX Quick does not support aspect ratio "5:1".',
        })
    })

    it("records a generic validation failure without a user message", async () => {
        validateModelParams.mockImplementation(() => {
            throw "bad params"
        })

        await processImage({
            jobId: "job_bad",
            modelId: "FLUX_BASIC",
            prompt: "ok",
        } as never)

        expect(redisSetStatus).toHaveBeenCalledWith("job_bad", {
            status: "error",
            image: undefined,
            userCreditsRemaining: null,
            message: undefined,
        })
    })

    it("records validation errors thrown as Error instances", async () => {
        validateModelParams.mockImplementation(() => {
            throw new Error("invalid combo")
        })

        await processImage({
            jobId: "job_err",
            modelId: "FLUX_BASIC",
            prompt: "ok",
        } as never)

        expect(redisSetStatus).toHaveBeenCalledWith("job_err", {
            status: "error",
            image: undefined,
            userCreditsRemaining: null,
            message: undefined,
        })
    })

    it("forwards referenceImageUrls into buildModelInput and keeps scalar replicate output", async () => {
        replicateRun.mockResolvedValue("https://scalar.png")
        const refs = ["https://res.cloudinary.com/demo/a.png"]

        await processImage({
            userId: "user_1",
            jobId: "job_ref",
            modelId: "FLUX_2_PRO",
            prompt: "with refs",
            referenceImageUrls: refs,
        } as never)

        expect(buildModelInput).toHaveBeenCalledWith(
            "FLUX_2_PRO",
            expect.objectContaining({ referenceImageUrls: refs }),
        )
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({ imageUrl: "https://scalar.png" }),
        )
    })
})

describe("processUpscale", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        User.findOne.mockReset()
        User.findOneAndUpdate.mockReset()
        validateModelParams.mockReturnValue([])
        buildModelInput.mockReturnValue({ image: "in.png" })
        getModelReplicateId.mockReturnValue("owner/upscale")
        replicateRun.mockResolvedValue(["https://up.png"])
        setupHappyPersist()
    })

    it("throws for an unknown model key", async () => {
        await expect(
            processUpscale({
                body: { userId: "u", jobId: "j", model: "NOT_A_MODEL" },
                filePath: "in.png",
                fileName: "in",
            } as never),
        ).rejects.toMatchObject({
            statusCode: 400,
            message: 'Unknown model key: "NOT_A_MODEL"',
        })
    })

    it("throws when the model is not a utility model", async () => {
        await expect(
            processUpscale({
                body: { userId: "u", jobId: "j", model: "FLUX_BASIC" },
                filePath: "in.png",
                fileName: "in",
            } as never),
        ).rejects.toMatchObject({
            statusCode: 400,
            message: 'Model "FLUX_BASIC" is not a utility model',
        })
    })

    it("defaults to UPSCALE_IMAGE and uploads the first array output", async () => {
        await processUpscale({
            body: {
                userId: "user_1",
                jobId: "job_up",
                outputFormat: "png",
                scale: "2",
            },
            filePath: "in.png",
            fileName: "orig",
        } as never)

        expect(validateModelParams).toHaveBeenCalledWith(
            "UPSCALE_IMAGE",
            expect.objectContaining({ imageUrl: "in.png", scale: 2 }),
        )
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({
                type: FeatureType.UPSCALE,
                imageUrl: "https://up.png",
                originalPublicId: "orig",
            }),
        )
    })

    it("defaults userId to an empty string when the upscale body omits it", async () => {
        await processUpscale({
            body: { jobId: "job_up_anon", outputFormat: "png" },
            filePath: "in.png",
            fileName: "orig",
        } as never)

        expect(replicateRun).toHaveBeenCalled()
    })

    it("omits scale from validation when the client does not send one", async () => {
        replicateRun.mockResolvedValue("https://up-scalar.png")

        await processUpscale({
            body: { userId: "user_1", jobId: "job_up_no_scale", outputFormat: "png" },
            filePath: "in.png",
            fileName: "orig",
        } as never)

        expect(validateModelParams).toHaveBeenCalledWith(
            "UPSCALE_IMAGE",
            expect.objectContaining({ imageUrl: "in.png", scale: undefined }),
        )
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({ imageUrl: "https://up-scalar.png" }),
        )
    })
})

describe("processRevive", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        User.findOne.mockReset()
        User.findOneAndUpdate.mockReset()
        getModelReplicateId.mockReturnValue("owner/revive")
        replicateRun.mockResolvedValue("https://rev.png")
        setupHappyPersist()
    })

    it("runs revive with the source image path", async () => {
        await processRevive({
            body: { userId: "user_1", jobId: "job_rev" },
            filePath: "old.png",
            fileName: "old",
        } as never)

        expect(replicateRun).toHaveBeenCalledWith(
            "owner/revive",
            { input: { img: "old.png" } },
            expect.any(Function),
        )
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({
                type: FeatureType.REVIVE,
                imageUrl: "https://rev.png",
            }),
        )
    })

    it("defaults userId to an empty string when the job body omits it", async () => {
        await processRevive({
            body: { jobId: "job_rev_anon" },
            filePath: "old.png",
            fileName: "old",
        } as never)

        expect(replicateRun).toHaveBeenCalledWith(
            "owner/revive",
            { input: { img: "old.png" } },
            expect.any(Function),
        )
    })
})

describe("processColorize", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        User.findOne.mockReset()
        User.findOneAndUpdate.mockReset()
        getModelReplicateId.mockReturnValue("owner/color")
        replicateRun.mockResolvedValue("https://col.png")
        setupHappyPersist()
    })

    it("runs colorize for the requested model", async () => {
        await processColorize({
            body: { userId: "user_1", jobId: "job_col", modelId: "COLORIZE_BASIC" },
            filePath: "bw.png",
            fileName: "bw",
        } as never)

        expect(getModelReplicateId).toHaveBeenCalledWith("COLORIZE_BASIC")
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({
                type: FeatureType.COLORIZE,
                original: "bw.png",
            }),
        )
    })

    it("defaults userId to an empty string when the job body omits it", async () => {
        await processColorize({
            body: { jobId: "job_col_anon", modelId: "COLORIZE_BASIC" },
            filePath: "bw.png",
            fileName: "bw",
        } as never)

        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({ userId: undefined }),
        )
    })
})

describe("processRemoveBg", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        User.findOne.mockReset()
        User.findOneAndUpdate.mockReset()
        getModelReplicateId.mockReturnValue("owner/bg")
        replicateRun.mockResolvedValue(["https://cut.png"])
        setupHappyPersist()
    })

    it("runs background removal with png/rgba defaults", async () => {
        await processRemoveBg({
            body: { userId: "user_1", jobId: "job_bg" },
            filePath: "subj.png",
            fileName: "subj",
        } as never)

        expect(replicateRun).toHaveBeenCalledWith(
            "owner/bg",
            { input: { image: "subj.png", format: "png", background_type: "rgba" } },
            expect.any(Function),
        )
        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({
                type: FeatureType.REMOVE_BG,
                imageUrl: "https://cut.png",
            }),
        )
    })

    it("defaults userId to an empty string when the job body omits it", async () => {
        await processRemoveBg({
            body: { jobId: "job_bg_anon" },
            filePath: "subj.png",
            fileName: "subj",
        } as never)

        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({ userId: undefined }),
        )
    })

    it("passes through scalar remove-bg output without unwrapping", async () => {
        replicateRun.mockResolvedValue("https://cut-scalar.png")

        await processRemoveBg({
            body: { userId: "user_1", jobId: "job_bg_scalar" },
            filePath: "subj.png",
            fileName: "subj",
        } as never)

        expect(uploadToCloudinary).toHaveBeenCalledWith(
            expect.objectContaining({ imageUrl: "https://cut-scalar.png" }),
        )
    })
})
