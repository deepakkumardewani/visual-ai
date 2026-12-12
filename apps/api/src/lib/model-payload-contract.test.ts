import { describe, it, expect, vi } from "vitest"
import { MODEL_REGISTRY, getModelKind, type ModelKey } from "@visual-ai/shared"
import schemaJson from "../../../../packages/shared/src/models/models.schema.json"
import { pickSupportedImageFields, type ImageFieldState } from "../../../web/src/utils/modelPayload"

vi.mock("../config/env.js", () => ({
    env: { CLOUDINARY_CLOUD_NAME: "demo-cloud" },
}))

import { buildModelInput, validateModelParams } from "./model-input.js"
import type { UserGenerationParams } from "./model-input.js"

interface SchemaInput {
    name: string
    required: boolean
    default: unknown
    ourParam: string | null
}
interface SchemaEntry {
    schemaUnavailable?: boolean
    inputs: SchemaInput[]
}
const schema = schemaJson as unknown as Record<string, SchemaEntry>

const IMAGE_KEYS = (Object.keys(MODEL_REGISTRY) as ModelKey[]).filter(
    (key) => getModelKind(MODEL_REGISTRY[key]) === "image",
)

/** A state with every control populated: the aspect ratio is deliberately one most models reject. */
const MAX_STATE: ImageFieldState = {
    aspectRatio: "7:5",
    outputFormat: "jpg",
    outputQuality: 100,
    noOfOutputs: 99,
}

/** The web body (as the API route sees it) for a model, with every optional input filled. */
function buildMaxPayload(key: ModelKey): Record<string, unknown> {
    const { fields } = MODEL_REGISTRY[key]
    const picked = pickSupportedImageFields(key, MAX_STATE)
    const params: UserGenerationParams = {
        prompt: "a lighthouse at dusk",
        aspectRatio: picked.aspectRatio,
        outputFormat: picked.outputFormat,
        outputQuality: picked.outputQuality,
        numOfOutputs: picked.noOfOutputs,
        imageUrl: "https://res.cloudinary.com/demo-cloud/image/upload/v1/src.png",
        referenceImageUrls: ["https://res.cloudinary.com/demo-cloud/image/upload/v1/ref.png"],
        scale: fields.scale ? Number(Object.keys(fields.scale.values)[0]) : undefined,
    }
    return buildModelInput(key, params)
}

function bodyFor(key: ModelKey): UserGenerationParams {
    const picked = pickSupportedImageFields(key, MAX_STATE)
    return {
        prompt: "a lighthouse at dusk",
        aspectRatio: picked.aspectRatio,
        outputFormat: picked.outputFormat,
        outputQuality: picked.outputQuality,
        numOfOutputs: picked.noOfOutputs,
    }
}

describe("model payload contract (web body -> buildModelInput vs models.schema.json)", () => {
    it("covers every image and utility registry key", () => {
        expect(IMAGE_KEYS.length).toBeGreaterThan(20)
        expect(IMAGE_KEYS).toContain("FLUX_QUICK")
        expect(IMAGE_KEYS).toContain("Z_IMAGE_TURBO")
    })

    describe.each(IMAGE_KEYS)("%s", (key) => {
        const entry = schema[key]

        it("has a JSON schema entry", () => {
            expect(entry, `${key} is missing from models.schema.json`).toBeDefined()
            expect(Array.isArray(entry.inputs)).toBe(true)
        })

        it("emits only keys listed in the model's schema inputs", () => {
            if (entry?.schemaUnavailable) return
            const allowed = new Set(entry.inputs.map((input) => input.name))
            const emitted = Object.keys(buildMaxPayload(key))
            const unknown = emitted.filter((name) => !allowed.has(name))
            expect(unknown).toEqual([])
        })

        it("supplies a value for every required input", () => {
            if (entry?.schemaUnavailable) return
            const payload = buildMaxPayload(key)
            const missing = entry.inputs
                .filter((input) => input.required && payload[input.name] === undefined)
                .map((input) => input.name)
            expect(missing).toEqual([])
        })

        it("is accepted by validateModelParams without rejection", () => {
            expect(() => validateModelParams(key, bodyFor(key))).not.toThrow()
        })
    })

    describe("schema availability", () => {
        it("flags schemaUnavailable only for the known models without a public schema", () => {
            const unavailable = IMAGE_KEYS.filter((key) => schema[key]?.schemaUnavailable).sort()
            expect(unavailable).toEqual(["IMAGEN_4_ULTRA", "UPSCALE_GOOGLE"])
            for (const key of unavailable) {
                expect(schema[key].inputs).toEqual([])
            }
        })
    })

    describe("regressions", () => {
        it("FLUX_QUICK sends aspect_ratio from the schema enum and no unsupported key", () => {
            const payload = buildModelInput("FLUX_QUICK", {
                ...bodyFor("FLUX_QUICK"),
                aspectRatio: "16:9",
            })
            expect(payload.aspect_ratio).toBe("16:9")
            const allowed = schema.FLUX_QUICK.inputs.map((input) => input.name)
            expect(Object.keys(payload).every((name) => allowed.includes(name))).toBe(true)
        })

        it("FLUX_QUICK falls back to a schema-allowed aspect ratio for a stale stored value", () => {
            const payload = buildMaxPayload("FLUX_QUICK")
            const enumValues = (
                schema.FLUX_QUICK.inputs.find((input) => input.name === "aspect_ratio") as
                    | (SchemaInput & { enum: string[] })
                    | undefined
            )?.enum
            expect(enumValues).toContain(payload.aspect_ratio)
        })

        it("Z_IMAGE_TURBO body carries no aspectRatio and its payload has no aspect_ratio", () => {
            const body = pickSupportedImageFields("Z_IMAGE_TURBO", MAX_STATE)
            expect(body).not.toHaveProperty("aspectRatio")
            expect(buildMaxPayload("Z_IMAGE_TURBO")).not.toHaveProperty("aspect_ratio")
        })

        it("a model without numOutputs never sends an output count", () => {
            const body = pickSupportedImageFields("Z_IMAGE_TURBO", MAX_STATE)
            expect(body).not.toHaveProperty("noOfOutputs")
        })
    })
})
