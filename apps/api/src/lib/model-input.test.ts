import { describe, it, expect, vi } from "vitest"
import { STYLE_PRESETS } from "@visual-ai/shared"

const { DEV_CLOUD_NAME } = vi.hoisted(() => ({ DEV_CLOUD_NAME: "demo-cloud" }))

vi.mock("../config/env.js", () => ({
    env: { CLOUDINARY_CLOUD_NAME: DEV_CLOUD_NAME },
}))

import {
    buildModelInput,
    getModelReplicateId,
    isAllowedReferenceImageUrl,
    validateModelParams,
    validateReferenceImageUrls,
} from "./model-input.js"
import type { UserGenerationParams } from "./model-input.js"

const cloudRefUrl = (cloud: string) => `https://res.cloudinary.com/${cloud}/image/upload/v1/ref.png`
const validCloudinaryRefUrl = cloudRefUrl(DEV_CLOUD_NAME)

describe("buildModelInput — per-model payload assertions", () => {
    describe("upscaler models", () => {
        it("Real-ESRGAN with scale 4 produces { image, scale: 4 } — numeric", () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
                scale: 4,
            }
            const payload = buildModelInput("UPSCALE_REAL_ESRGAN", params)
            expect(payload.image).toBe("https://example.com/image.jpg")
            expect(payload.scale).toBe(4)
            expect(typeof payload.scale).toBe("number")
        })

        it('Pruna with scale 4 produces { image, factor: 4, upscale_mode: "factor" }', () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
                scale: 4,
            }
            const payload = buildModelInput("UPSCALE_PRUNA", params)
            expect(payload.image).toBe("https://example.com/image.jpg")
            expect(payload.factor).toBe(4)
            expect(typeof payload.factor).toBe("number")
            expect(payload.upscale_mode).toBe("factor")
        })

        it('Google Upscaler with scale 4 produces { image, upscale_factor: "x4" } — string', () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
                scale: 4,
            }
            const payload = buildModelInput("UPSCALE_GOOGLE", params)
            expect(payload.image).toBe("https://example.com/image.jpg")
            expect(payload.upscale_factor).toBe("x4")
            expect(typeof payload.upscale_factor).toBe("string")
        })

        it("Clarity Pro with scale 4 produces { image, scale_factor: 4 } — numeric", () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
                scale: 4,
            }
            const payload = buildModelInput("UPSCALE_CLARITY_PRO", params)
            expect(payload.image).toBe("https://example.com/image.jpg")
            expect(payload.scale_factor).toBe(4)
            expect(typeof payload.scale_factor).toBe("number")
        })

        it('Topaz with scale 4 produces { image, upscale_factor: "4x" } — string', () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
                scale: 4,
            }
            const payload = buildModelInput("UPSCALE_TOPAZ", params)
            expect(payload.image).toBe("https://example.com/image.jpg")
            expect(payload.upscale_factor).toBe("4x")
            expect(typeof payload.upscale_factor).toBe("string")
        })

        it("Recraft with no scale produces { image } — no scale key", () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
            }
            const payload = buildModelInput("UPSCALE_RECRAFT", params)
            expect(payload.image).toBe("https://example.com/image.jpg")
            expect(payload.scale).toBeUndefined()
            expect(payload.upscale_factor).toBeUndefined()
            expect(payload.scale_factor).toBeUndefined()
            expect(Object.keys(payload)).toEqual(["image"])
        })
    })

    describe("fixed model-level inputs", () => {
        it("COLORIZE_BASIC always sends model_name Stable alongside the image", () => {
            const payload = buildModelInput("COLORIZE_BASIC", {
                imageUrl: "https://example.com/old-photo.jpg",
            })
            expect(payload).toEqual({
                model_name: "Stable",
                input_image: "https://example.com/old-photo.jpg",
            })
        })
    })

    describe("existing generation models (backward compatibility)", () => {
        it("FLUX_BASIC payload unchanged from before this phase", () => {
            const params: UserGenerationParams = {
                prompt: "a cat",
                aspectRatio: "16:9",
                outputFormat: "png",
            }
            const payload = buildModelInput("FLUX_BASIC", params)
            // Payload includes all declared fields with defaults
            expect(payload.prompt).toBe("a cat")
            expect(payload.aspect_ratio).toBe("16:9")
            expect(payload.output_format).toBe("png")
            // Should NOT include any scale-related keys
            expect(payload.scale).toBeUndefined()
            expect(payload.factor).toBeUndefined()
            expect(payload.upscale_factor).toBeUndefined()
            expect(payload.scale_factor).toBeUndefined()
        })

        it("UPSCALE_IMAGE (legacy upscaler) produces { prompt, image }", () => {
            const params: UserGenerationParams = {
                prompt: "enhance quality",
                imageUrl: "https://example.com/image.jpg",
            }
            const payload = buildModelInput("UPSCALE_IMAGE", params)
            expect(payload.prompt).toBe("enhance quality")
            expect(payload.image).toBe("https://example.com/image.jpg")
        })

        it("maps GPT Image 2 jpg to jpeg and number_of_images", () => {
            const payload = buildModelInput("GPT_IMAGE_2", {
                prompt: "a fox",
                aspectRatio: "1:1",
                outputFormat: "jpg",
                numOfOutputs: 2,
                imageUrl: "https://example.com/ref.png",
            })
            expect(payload.output_format).toBe("jpeg")
            expect(payload.number_of_images).toBe(2)
            expect(payload.input_images).toEqual(["https://example.com/ref.png"])
        })

        it("maps jpeg to jpg when the model only allows jpg", () => {
            const payload = buildModelInput("NANO_BANANA_PRO", {
                prompt: "studio",
                aspectRatio: "1:1",
                outputFormat: "jpeg",
            })
            expect(payload.output_format).toBe("jpg")
        })

        it("keeps an unknown format string and applies field defaults", () => {
            const payload = buildModelInput("FLUX_QUICK", {
                outputFormat: "tiff",
            })
            expect(payload.prompt).toBe("")
            expect(payload.output_format).toBe("tiff")
            expect(payload.output_quality).toBe(0)
            expect(payload.num_outputs).toBe(1)
        })

        it("defaults aspect ratio and empty output format", () => {
            const payload = buildModelInput("FLUX_BASIC", { prompt: "fox" })
            expect(payload.aspect_ratio).toBe("")
            expect(payload.output_format).toBe("")
        })

        it("uses max_images for Seedream and leaves image input off without a URL", () => {
            const payload = buildModelInput("SEEDREAM_4", {
                prompt: "city",
                aspectRatio: "16:9",
            })
            expect(payload.max_images).toBe(1)
            expect(payload.image_input).toBeUndefined()
        })

        it("maps colorize/revive/remove-bg image keys", () => {
            expect(
                buildModelInput("COLORIZE_BASIC", { prompt: "color", imageUrl: "https://i/a.png" })
                    .input_image,
            ).toBe("https://i/a.png")
            expect(
                buildModelInput("COLORIZE_ADVANCED", {
                    prompt: "color",
                    imageUrl: "https://i/a.png",
                }).image,
            ).toBe("https://i/a.png")
            expect(
                buildModelInput("REVIVE", { prompt: "fix", imageUrl: "https://i/a.png" }).img,
            ).toBe("https://i/a.png")
            expect(
                buildModelInput("BACKGROUND_REMOVER", {
                    prompt: "cut",
                    imageUrl: "https://i/a.png",
                }).image,
            ).toBe("https://i/a.png")
        })

        it("throws for an unknown model key", () => {
            expect(() => buildModelInput("NOT_A_MODEL" as any, { prompt: "x" })).toThrow(
                /unknown model key/,
            )
        })

        it("maps referenceImageUrls to a string input key when the model expects one image", () => {
            const url = "https://res.cloudinary.com/demo/ref.png"
            const payload = buildModelInput("GROK_IMAGINE", {
                prompt: "city",
                referenceImageUrls: [url, "https://res.cloudinary.com/demo/ref2.png"],
            })
            expect(payload.image).toBe(url)
        })

        it("maps referenceImageUrls to an array input key when the model accepts many", () => {
            const urls = [
                "https://res.cloudinary.com/demo/a.png",
                "https://res.cloudinary.com/demo/b.png",
            ]
            const payload = buildModelInput("FLUX_2_PRO", {
                prompt: "blend",
                referenceImageUrls: urls,
            })
            expect(payload.input_images).toEqual(urls)
        })

        it("omits image input when no reference urls or imageUrl are provided", () => {
            const payload = buildModelInput("FLUX_2_PRO", { prompt: "solo" })
            expect(payload.input_images).toBeUndefined()
        })
    })
})

describe("isAllowedReferenceImageUrl", () => {
    it("accepts an https Cloudinary upload URL for the configured cloud name", () => {
        expect(isAllowedReferenceImageUrl(validCloudinaryRefUrl)).toBe(true)
    })

    it("rejects non-https, wrong host, missing upload path, wrong cloud, and malformed urls", () => {
        expect(
            isAllowedReferenceImageUrl(
                `http://res.cloudinary.com/${DEV_CLOUD_NAME}/image/upload/a.png`,
            ),
        ).toBe(false)
        expect(
            isAllowedReferenceImageUrl(`https://evil.example/${DEV_CLOUD_NAME}/image/upload/a.png`),
        ).toBe(false)
        expect(
            isAllowedReferenceImageUrl(`https://res.cloudinary.com/${DEV_CLOUD_NAME}/a.png`),
        ).toBe(false)
        expect(isAllowedReferenceImageUrl(cloudRefUrl(`not-${DEV_CLOUD_NAME}`))).toBe(false)
        expect(isAllowedReferenceImageUrl("not-a-url")).toBe(false)
    })
})

describe("validateReferenceImageUrls", () => {
    it("ignores empty or missing reference urls", () => {
        expect(() => validateReferenceImageUrls("FLUX_2_PRO", undefined)).not.toThrow()
        expect(() => validateReferenceImageUrls("FLUX_2_PRO", [])).not.toThrow()
    })

    it("rejects unknown models, models without imageInput, over-max counts, and bad urls", () => {
        expect(() => validateReferenceImageUrls("NOPE" as any, [validCloudinaryRefUrl])).toThrow(
            /Unknown model key/,
        )
        expect(() => validateReferenceImageUrls("FLUX_BASIC", [validCloudinaryRefUrl])).toThrow(
            /does not accept reference images/,
        )
        const tooMany = Array.from({ length: 9 }, (_, i) => `${validCloudinaryRefUrl}?i=${i}`)
        expect(() => validateReferenceImageUrls("FLUX_2_PRO", tooMany)).toThrow(/at most 8/)
        expect(() =>
            validateReferenceImageUrls("FLUX_2_PRO", ["https://evil.example/a.png"]),
        ).toThrow(/valid Cloudinary upload URL/)
    })

    it("accepts valid urls within the model limit", () => {
        expect(() =>
            validateReferenceImageUrls("FLUX_2_PRO", [validCloudinaryRefUrl]),
        ).not.toThrow()
    })
})

describe("getModelReplicateId", () => {
    it("returns the registry replicate id", () => {
        expect(getModelReplicateId("FLUX_BASIC")).toBe("black-forest-labs/flux-dev")
    })

    it("throws for an unknown model key", () => {
        expect(() => getModelReplicateId("MISSING" as any)).toThrow(/unknown model key/)
    })
})

describe("validateModelParams — scale validation", () => {
    describe("invalid: scale sent to model without scale field", () => {
        it("Recraft + scale sent throws error", () => {
            const params: UserGenerationParams = {
                scale: 4,
            }
            expect(() => validateModelParams("UPSCALE_RECRAFT", params)).toThrow(
                /does not support scale/,
            )
        })

        it("FLUX_BASIC + scale sent throws error", () => {
            const params: UserGenerationParams = {
                scale: 4,
            }
            expect(() => validateModelParams("FLUX_BASIC", params)).toThrow(
                /does not support scale/,
            )
        })
    })

    describe("invalid: unsupported scale value", () => {
        it("Google Upscaler with scale 8 (unsupported) throws error", () => {
            const params: UserGenerationParams = {
                scale: 8,
            }
            expect(() => validateModelParams("UPSCALE_GOOGLE", params)).toThrow(
                /does not support scale value 8/,
            )
        })

        it("Real-ESRGAN with scale 3 (unsupported) throws error", () => {
            const params: UserGenerationParams = {
                scale: 3,
            }
            expect(() => validateModelParams("UPSCALE_REAL_ESRGAN", params)).toThrow(
                /does not support scale value 3/,
            )
        })
    })

    describe("valid: supported scale values", () => {
        it("Real-ESRGAN accepts scale 2", () => {
            const params: UserGenerationParams = {
                scale: 2,
            }
            expect(() => validateModelParams("UPSCALE_REAL_ESRGAN", params)).not.toThrow()
        })

        it("Real-ESRGAN accepts scale 4", () => {
            const params: UserGenerationParams = {
                scale: 4,
            }
            expect(() => validateModelParams("UPSCALE_REAL_ESRGAN", params)).not.toThrow()
        })

        it("Pruna accepts scale 2, 4, 8", () => {
            for (const scale of [2, 4, 8]) {
                const params: UserGenerationParams = { scale }
                expect(() => validateModelParams("UPSCALE_PRUNA", params)).not.toThrow()
            }
        })

        it("Clarity Pro accepts scale 2, 4, 8, 16", () => {
            for (const scale of [2, 4, 8, 16]) {
                const params: UserGenerationParams = { scale }
                expect(() => validateModelParams("UPSCALE_CLARITY_PRO", params)).not.toThrow()
            }
        })

        it("Google Upscaler accepts scale 2, 4", () => {
            for (const scale of [2, 4]) {
                const params: UserGenerationParams = { scale }
                expect(() => validateModelParams("UPSCALE_GOOGLE", params)).not.toThrow()
            }
        })

        it("Topaz accepts scale 2, 4, 6", () => {
            for (const scale of [2, 4, 6]) {
                const params: UserGenerationParams = { scale }
                expect(() => validateModelParams("UPSCALE_TOPAZ", params)).not.toThrow()
            }
        })
    })

    describe("edge case: scale omitted (no validation error)", () => {
        it("upscaler without scale in params does not throw", () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
            }
            expect(() => validateModelParams("UPSCALE_GOOGLE", params)).not.toThrow()
        })

        it("Recraft without scale does not throw", () => {
            const params: UserGenerationParams = {
                imageUrl: "https://example.com/image.jpg",
            }
            expect(() => validateModelParams("UPSCALE_RECRAFT", params)).not.toThrow()
        })
    })

    it("throws for an unknown model key", () => {
        expect(() => validateModelParams("NOPE" as any, {})).toThrow(/Unknown model key/)
    })

    it("drops aspectRatio on models that do not support it and reports it", () => {
        expect(validateModelParams("Z_IMAGE_TURBO", { aspectRatio: "16:9" })).toEqual([
            "aspectRatio",
        ])
    })

    it("reports no dropped fields when every param is supported", () => {
        expect(validateModelParams("FLUX_BASIC", { aspectRatio: "1:1" })).toEqual([])
    })

    it("rejects an aspect ratio not listed for the model", () => {
        expect(() => validateModelParams("FLUX_BASIC", { aspectRatio: "32:9" })).toThrow(
            /does not support aspect ratio "32:9"/,
        )
    })

    it("drops outputQuality on models that do not support it and reports it", () => {
        expect(validateModelParams("GPT_IMAGE_2", { outputQuality: 80 })).toEqual(["outputQuality"])
    })

    it("rejects multiple outputs when the model has no numOutputs field", () => {
        expect(() => validateModelParams("COLORIZE_BASIC", { numOfOutputs: 2 })).toThrow(
            /generates one image at a time/,
        )
    })

    it("allows a single output even when numOutputs is unsupported", () => {
        expect(() => validateModelParams("COLORIZE_BASIC", { numOfOutputs: 1 })).not.toThrow()
    })

    it("rejects unknown styleId and enhanceMode, and ignores empty values", () => {
        expect(() => validateModelParams("FLUX_BASIC", { styleId: "not-a-style" })).toThrow(
            /Unknown styleId/,
        )
        expect(() => validateModelParams("FLUX_BASIC", { enhanceMode: "turbo" })).toThrow(
            /Unknown enhanceMode/,
        )
        expect(() =>
            validateModelParams("FLUX_BASIC", { styleId: "", enhanceMode: "" }),
        ).not.toThrow()
        expect(() =>
            validateModelParams("FLUX_BASIC", {
                styleId: STYLE_PRESETS[1].id,
                enhanceMode: "auto",
                aspectRatio: "16:9",
            }),
        ).not.toThrow()
    })
})
