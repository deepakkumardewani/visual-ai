import { beforeEach, describe, expect, it, vi } from "vitest"

const replicateState = vi.hoisted(() => {
    const run = vi.fn().mockResolvedValue(["https://out.png"])
    const constructed: Array<{ auth?: string }> = []
    class Replicate {
        run = run
        constructor(options: { auth?: string }) {
            constructed.push(options)
        }
    }
    return { run, constructed, Replicate }
})

const envState = vi.hoisted(() => ({ E2E_USER_IDS: [] as string[], REPLICATE_API_TOKEN: "tok" }))

vi.mock("../config/env.js", () => ({ env: envState }))

vi.mock("./logger.js", () => ({
    createLogger: () => ({ warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}))

vi.mock("replicate", () => ({
    default: replicateState.Replicate,
}))

const {
    replicate,
    runReplicate,
    FAKE_REPLICATE_OUTPUT_URL,
    FAKE_REPLICATE_AUDIO_URL,
    FAKE_REPLICATE_VIDEO_URL,
    FAKE_REPLICATE_TRANSCRIPT_URL,
    FAKE_VOICE_ID,
    buildModelInput,
    getModelReplicateId,
} = await import("./replicate.js")

const BASE_PARAMS = {
    prompt: "a photo of a cat",
    aspectRatio: "16:9",
    outputFormat: "jpg",
    outputQuality: 80,
    numOfOutputs: 2,
}

describe("replicate client wrapper", () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it("constructs the SDK client with the Replicate API token", () => {
        expect(replicateState.constructed).toHaveLength(1)
        expect(replicateState.constructed[0]?.auth).toEqual(expect.any(String))
        expect(replicateState.constructed[0]?.auth?.length).toBeGreaterThan(0)
    })

    it("exposes a runnable client instance", async () => {
        await expect(
            replicate.run("owner/model" as never, { input: { prompt: "x" } }),
        ).resolves.toEqual(["https://out.png"])
        expect(replicateState.run).toHaveBeenCalled()
    })
})

describe("runReplicate", () => {
    const base = { model: "owner/model" as const, input: { prompt: "x" } }

    beforeEach(() => {
        vi.clearAllMocks()
        envState.E2E_USER_IDS = []
    })

    it("returns the fixture and never calls Replicate for an e2e user", async () => {
        envState.E2E_USER_IDS = ["user_e2e"]
        await expect(runReplicate({ ...base, userId: "user_e2e" })).resolves.toEqual([
            FAKE_REPLICATE_OUTPUT_URL,
        ])
        expect(replicateState.run).not.toHaveBeenCalled()
    })

    it("matches any id in a multi-id list", async () => {
        envState.E2E_USER_IDS = ["user_a", "user_b"]
        await runReplicate({ ...base, userId: "user_b" })
        expect(replicateState.run).not.toHaveBeenCalled()
    })

    it("uses the real client for non-listed users", async () => {
        envState.E2E_USER_IDS = ["user_e2e"]
        const onProgress = vi.fn()
        await expect(runReplicate({ ...base, userId: "owner", onProgress })).resolves.toEqual([
            "https://out.png",
        ])
        expect(replicateState.run).toHaveBeenCalledWith(
            "owner/model",
            { input: { prompt: "x" } },
            onProgress,
        )
    })

    it("uses the real client when the list is empty", async () => {
        await runReplicate({ ...base, userId: "user_e2e" })
        expect(replicateState.run).toHaveBeenCalledTimes(1)
    })

    it("never treats an empty userId as a test user", async () => {
        envState.E2E_USER_IDS = [""]
        await runReplicate({ ...base, userId: "" })
        expect(replicateState.run).toHaveBeenCalledTimes(1)
    })
})

describe("runReplicate fake output by model kind", () => {
    const E2E_USER = "user_e2e"

    beforeEach(() => {
        vi.clearAllMocks()
        envState.E2E_USER_IDS = [E2E_USER]
    })

    const asModel = (key: Parameters<typeof getModelReplicateId>[0]) =>
        getModelReplicateId(key) as `${string}/${string}`

    it.each([
        ["song", "MINIMAX_MUSIC_26", FAKE_REPLICATE_AUDIO_URL],
        ["music", "LYRIA_2", FAKE_REPLICATE_AUDIO_URL],
        ["speech", "MINIMAX_SPEECH_28_HD", FAKE_REPLICATE_AUDIO_URL],
        ["voice clone", "MINIMAX_VOICE_CLONE", FAKE_VOICE_ID],
        ["video", "P_VIDEO", FAKE_REPLICATE_VIDEO_URL],
        ["video watermark", "VIDEO_WATERMARK", FAKE_REPLICATE_VIDEO_URL],
        ["autocaption", "AUTOCAPTION", [FAKE_REPLICATE_VIDEO_URL, FAKE_REPLICATE_TRANSCRIPT_URL]],
        ["image watermark", "IMAGE_WATERMARK", [FAKE_REPLICATE_OUTPUT_URL]],
        ["image", "FLUX_BASIC", [FAKE_REPLICATE_OUTPUT_URL]],
    ] as const)(
        "returns the %s fixture without calling Replicate",
        async (_label, key, expected) => {
            await expect(
                runReplicate({ userId: E2E_USER, model: asModel(key), input: {} }),
            ).resolves.toEqual(expected)
            expect(replicateState.run).not.toHaveBeenCalled()
        },
    )

    it("falls back to the image fixture for a model missing from the registry", async () => {
        await expect(
            runReplicate({ userId: E2E_USER, model: "nobody/unknown-model", input: {} }),
        ).resolves.toEqual([FAKE_REPLICATE_OUTPUT_URL])
        expect(replicateState.run).not.toHaveBeenCalled()
    })

    it("selects the real client for a non-e2e user on a media model", async () => {
        await runReplicate({ userId: "someone_else", model: asModel("P_VIDEO"), input: {} })
        expect(replicateState.run).toHaveBeenCalledTimes(1)
    })
})

describe("buildModelInput re-export", () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it("FLUX_QUICK includes prompt/aspect_ratio/format/quality/num_outputs", () => {
        const input = buildModelInput("FLUX_QUICK", BASE_PARAMS)
        expect(input.prompt).toBe("a photo of a cat")
        expect(input.output_format).toBe("jpg")
        expect(input.output_quality).toBe(80)
        expect(input.num_outputs).toBe(2)
        expect(input.aspect_ratio).toBe(BASE_PARAMS.aspectRatio)
    })

    it("FLUX_BASIC includes aspect_ratio, num_outputs, and output_quality", () => {
        const input = buildModelInput("FLUX_BASIC", BASE_PARAMS)
        expect(input.aspect_ratio).toBe("16:9")
        expect(input.num_outputs).toBe(2)
        expect(input.output_quality).toBe(80)
    })

    it("FLUX_PRO excludes num_outputs and output_quality (registry constraint)", () => {
        const input = buildModelInput("FLUX_PRO", BASE_PARAMS)
        expect(input.aspect_ratio).toBe("16:9")
        expect(input.output_format).toBe("jpg")
        expect(input.num_outputs).toBeUndefined()
        expect(input.output_quality).toBeUndefined()
    })

    it("FLUX_1_1_PRO has the same constraints as FLUX_PRO", () => {
        const input = buildModelInput("FLUX_1_1_PRO", BASE_PARAMS)
        expect(input.aspect_ratio).toBe("16:9")
        expect(input.num_outputs).toBeUndefined()
        expect(input.output_quality).toBeUndefined()
    })

    it("FLUX_REALISM includes num_outputs but excludes aspect_ratio", () => {
        const input = buildModelInput("FLUX_REALISM", BASE_PARAMS)
        expect(input.num_outputs).toBe(2)
        expect(input.aspect_ratio).toBeUndefined()
    })

    it("defaults a missing prompt to an empty string", () => {
        const input = buildModelInput("FLUX_BASIC", {})
        expect(input.prompt).toBe("")
    })

    it("throws for an unknown model key", () => {
        expect(() => {
            // @ts-expect-error intentional bad key
            buildModelInput("NONEXISTENT", {})
        }).toThrow()
    })
})

describe("getModelReplicateId re-export", () => {
    beforeEach(() => {
        vi.clearAllMocks()
    })

    it("returns the FLUX_BASIC replicateId", () => {
        expect(getModelReplicateId("FLUX_BASIC")).toBe("black-forest-labs/flux-dev")
    })

    it("returns the FLUX_REALISM replicateId including version hash", () => {
        expect(getModelReplicateId("FLUX_REALISM").startsWith("xlabs-ai/flux-dev-realism:")).toBe(
            true,
        )
    })

    it("throws for an unknown model key", () => {
        expect(() => {
            // @ts-expect-error intentional bad key
            getModelReplicateId("DOES_NOT_EXIST")
        }).toThrow()
    })
})
