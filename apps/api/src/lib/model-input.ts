import { ENHANCE_MODES, MODEL_REGISTRY, STYLE_PRESETS } from "@visual-ai/shared"
import type { ModelKey } from "@visual-ai/shared"

import { env } from "../config/env.js"
import { BadRequestError } from "./errors.js"

const CLOUDINARY_HOST = "res.cloudinary.com"

export function isAllowedReferenceImageUrl(url: string): boolean {
    try {
        const parsed = new URL(url)
        if (parsed.protocol !== "https:") return false
        if (parsed.hostname !== CLOUDINARY_HOST) return false
        // Real shape: /<cloud>/image/upload/...
        const [, cloudSegment, resourceType, deliveryType] = parsed.pathname.split("/")
        if (resourceType !== "image" || deliveryType !== "upload") return false
        return cloudSegment === env.CLOUDINARY_CLOUD_NAME
    } catch {
        return false
    }
}

export function validateReferenceImageUrls(
    modelKey: ModelKey,
    referenceImageUrls: string[] | undefined,
): void {
    if (!referenceImageUrls?.length) return

    const entry = MODEL_REGISTRY[modelKey]
    if (!entry) throw new BadRequestError(`Unknown model key: "${modelKey}"`)
    if (!entry.fields.imageInput) {
        throw new BadRequestError(
            `Model "${modelKey}" does not accept reference images. Remove referenceImageUrls from the request.`,
        )
    }

    const max = entry.fields.imageInput.max ?? 1
    if (referenceImageUrls.length > max) {
        throw new BadRequestError(`Model "${modelKey}" accepts at most ${max} reference image(s).`)
    }

    for (const url of referenceImageUrls) {
        if (!isAllowedReferenceImageUrl(url)) {
            throw new BadRequestError(
                "Each reference image URL must be a valid Cloudinary upload URL.",
            )
        }
    }
}

/** User-supplied generation parameters — only the fields common to all generation models. */
export interface UserGenerationParams {
    prompt?: string
    aspectRatio?: string
    outputFormat?: string
    outputQuality?: number
    numOfOutputs?: number
    /** Style preset id — t2i only */
    styleId?: string
    /** Enhancement mode — t2i only */
    enhanceMode?: string
    /** Image URL for upscaling or image-to-image tasks */
    imageUrl?: string
    /** Reference image URLs for t2i models with imageInput */
    referenceImageUrls?: string[]
    /** Scale/upscale factor (model-specific semantics) */
    scale?: number
}

/**
 * Maps UI format labels (`jpg`) onto the model's OpenAPI enum (`jpeg` for GPT Image 2).
 */
function normalizeOutputFormat(format: string, allowed: ReadonlyArray<string>): string {
    if (!format) return format
    if (allowed.includes(format)) return format
    if (format === "jpg" && allowed.includes("jpeg")) return "jpeg"
    if (format === "jpeg" && allowed.includes("jpg")) return "jpg"
    return format
}

/**
 * Validates user-supplied params against the selected model's registry fields.
 * Throws a BadRequestError (400) for genuinely invalid values (disallowed enum, scale,
 * multiple outputs on a single-output model). Default/placeholder values for fields the model
 * does not support (aspectRatio, outputQuality) are not errors: older cached clients always
 * send them, so they are reported back as dropped and never reach the provider.
 * @returns the names of the unsupported fields that were ignored.
 */
export function validateModelParams(
    modelKey: ModelKey,
    userParams: UserGenerationParams,
): string[] {
    const entry = MODEL_REGISTRY[modelKey]
    if (!entry) throw new BadRequestError(`Unknown model key: "${modelKey}"`)

    const { fields, label } = entry
    const droppedFields: string[] = []

    if (userParams.aspectRatio !== undefined && !fields.aspectRatio) {
        droppedFields.push("aspectRatio")
    }
    if (
        userParams.aspectRatio &&
        fields.aspectRatio &&
        !fields.aspectRatio.values.includes(userParams.aspectRatio)
    ) {
        throw new BadRequestError(
            `${label} does not support aspect ratio "${userParams.aspectRatio}". Allowed: ${fields.aspectRatio.values.join(", ")}.`,
        )
    }
    if (userParams.outputQuality !== undefined && !fields.outputQuality) {
        droppedFields.push("outputQuality")
    }
    if (
        userParams.numOfOutputs !== undefined &&
        userParams.numOfOutputs > 1 &&
        !fields.numOutputs
    ) {
        throw new BadRequestError(`${label} generates one image at a time. Choose 1 output.`)
    }

    // Validate styleId if provided
    if (userParams.styleId !== undefined && userParams.styleId !== "") {
        const validStyleIds = STYLE_PRESETS.map((p) => p.id)
        if (!validStyleIds.includes(userParams.styleId as any)) {
            throw new BadRequestError(
                `Unknown styleId: "${userParams.styleId}". Allowed: ${validStyleIds.join(", ")}.`,
            )
        }
    }

    // Validate enhanceMode if provided
    if (userParams.enhanceMode !== undefined && userParams.enhanceMode !== "") {
        if (!ENHANCE_MODES.includes(userParams.enhanceMode as any)) {
            throw new BadRequestError(
                `Unknown enhanceMode: "${userParams.enhanceMode}". Allowed: ${ENHANCE_MODES.join(", ")}.`,
            )
        }
    }

    // Validate scale if provided
    if (userParams.scale !== undefined) {
        if (!fields.scale) {
            throw new BadRequestError(`${label} does not support scale.`)
        }
        if (!Object.prototype.hasOwnProperty.call(fields.scale.values, userParams.scale)) {
            throw new BadRequestError(
                `${label} does not support scale value ${userParams.scale}. Allowed: ${Object.keys(fields.scale.values).join(", ")}.`,
            )
        }
    }

    return droppedFields
}

/**
 * Builds the Replicate input object for a given model key.
 * Reads supported fields from the registry — unknown or unsupported params are silently dropped.
 * Maps `inputKey` variants (e.g. `num_outputs`, `max_images`) automatically.
 */
export function buildModelInput(
    modelKey: ModelKey,
    userParams: UserGenerationParams,
): Record<string, unknown> {
    const entry = MODEL_REGISTRY[modelKey]
    if (!entry) throw new Error(`buildModelInput: unknown model key "${modelKey}"`)

    const { fields } = entry
    const input: Record<string, unknown> = { ...entry.fixedInput }

    if (fields.prompt) {
        input.prompt = userParams.prompt ?? ""
    }
    if (fields.aspectRatio) {
        input.aspect_ratio = userParams.aspectRatio ?? ""
    }
    if (fields.outputFormat) {
        input.output_format = normalizeOutputFormat(
            userParams.outputFormat ?? "",
            fields.outputFormat.values,
        )
    }
    if (fields.outputQuality) {
        input.output_quality = userParams.outputQuality ?? 0
    }
    if (fields.numOutputs) {
        // Map to the model-specific input key (num_outputs / max_images / number_of_images)
        input[fields.numOutputs.inputKey] = userParams.numOfOutputs ?? 1
    }

    if (fields.imageInput) {
        const refUrls = userParams.referenceImageUrls?.filter(Boolean) ?? []
        if (refUrls.length > 0) {
            input[fields.imageInput.inputKey] = fields.imageInput.array ? refUrls : refUrls[0]
        } else if (userParams.imageUrl) {
            input[fields.imageInput.inputKey] = fields.imageInput.array
                ? [userParams.imageUrl]
                : userParams.imageUrl
        }
    }

    if (fields.scale && userParams.scale !== undefined) {
        // Map the canonical scale value (2, 4, etc.) to the model-native value
        input[fields.scale.inputKey] = fields.scale.values[userParams.scale]
        // Apply any extra inputs (e.g. Pruna's upscale_mode: 'factor')
        if (fields.scale.extraInput) {
            Object.assign(input, fields.scale.extraInput)
        }
    }

    return input
}

/**
 * Returns the Replicate model identifier string for a registry key.
 * Throws if the key is not found in the registry.
 */
export function getModelReplicateId(modelKey: ModelKey): string {
    const entry = MODEL_REGISTRY[modelKey]
    if (!entry) throw new Error(`getModelReplicateId: unknown model key "${modelKey}"`)
    return entry.replicateId
}
