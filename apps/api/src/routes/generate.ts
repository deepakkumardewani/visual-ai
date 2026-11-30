import { Router } from "express"
import { NextFunction, Request, Response } from "express"
import {
    GENERATION_SOURCE_FLAG,
    isGenerationSource,
    requiresPro,
    type ModelKey,
} from "@visual-ai/shared"

import { asyncHandler } from "../lib/async-handler.js"
import { BadRequestError, PremiumModelRequiresProError } from "../lib/errors.js"
import { createLogger } from "../lib/logger.js"
import { validateReferenceImageUrls } from "../lib/model-input.js"
import { enqueueGeneration } from "../queue/generation-queue.js"
import { requireAuth } from "../middlewares/clerk.js"
import { requireFlag } from "../middlewares/require-flag.js"
import {
    MAX_REFERENCE_IMAGES_PER_REQUEST,
    referenceImagesUpload,
    upload,
} from "../middlewares/multer.js"
import { resolveUserIsPro } from "../services/generation-service.js"
import { RedisService } from "../services/redis-service.js"
import { Props } from "../types"

const logger = createLogger("generate-route")

const jobStatusService = new RedisService()

export const generateRoute = Router()

/** Prefers the verified session; falls back to `req.body.userId` only when no session is attached. */
function authedUserId(req: Request): string {
    return req.auth?.userId ?? req.body?.userId ?? ""
}

/**
 * Makes the job body's userId server-trusted: the e2e fake-Replicate decision and credit
 * accounting key off it, so a client-supplied value must never survive. Must run after
 * multer on multipart routes, since multer replaces req.body.
 */
function stampAuthedUserId(req: Request, _res: Response, next: NextFunction) {
    req.body = { ...req.body, userId: authedUserId(req) }
    next()
}

/**
 * Flag-gates image generation sent by a flagged surface (the sketch tool marks its requests
 * with `source`). Requests without a source are ordinary image generation and pass untouched.
 * The marker is stripped once checked so the job body matches a plain image request.
 */
function requireGenerationSourceFlag(req: Request, res: Response, next: NextFunction) {
    const { source, ...body } = req.body ?? {}
    if (source === undefined) {
        next()
        return
    }
    if (!isGenerationSource(source)) {
        next(new BadRequestError("Unknown generation source"))
        return
    }
    req.body = body
    return requireFlag(GENERATION_SOURCE_FLAG[source])(req, res, next)
}

function acceptResponse(res: Response) {
    res.status(202).json({
        message: "Processing started",
        status: "processing",
    })
}

// Real-time Progress Tracking Endpoint
// Provides SSE (Server-Sent Events) for tracking upscale job progress
generateRoute.get("/progress", async (req: Request, res: Response) => {
    const jobId = req.query.jobId as string

    // Set headers for SSE
    res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
        "Content-Encoding": "none",
    })

    await jobStatusService.setStatus(jobId, {
        status: "processing",
        image: undefined,
        userCreditsRemaining: null,
    })

    // Send initial status
    const status = await jobStatusService.getStatus(jobId)
    if (status) {
        res.write(`data: ${JSON.stringify(status)}\n\n`)
    }

    const interval = setInterval(async () => {
        const status = await jobStatusService.getStatus(jobId)
        if (status) {
            res.write(`data: ${JSON.stringify(status)}\n\n`)
        }

        if (
            status?.image &&
            status?.userCreditsRemaining !== null &&
            (status?.status === "completed" || status?.status === "error")
        ) {
            res.write(`data: ${JSON.stringify(status)}\n\n`)
        }
    }, 1000)

    const cleanup = async () => {
        logger.debug({ jobId }, "SSE connection closed")
        clearInterval(interval)
        await jobStatusService.deleteStatus(jobId)
        res.end()
    }

    res.on("close", cleanup)
})

// AI Image Generation Endpoint
// Fire-and-forget: starts background job, returns 202 immediately
function attachReferenceUploadBody(req: Request, _res: Response, next: () => void) {
    req.body = {
        ...req.body,
        userId: authedUserId(req),
        feature: "reference",
        format: req.body.format ?? "png",
    }
    next()
}

generateRoute.post(
    "/generate/reference-images",
    // @ts-ignore
    requireAuth,
    attachReferenceUploadBody,
    referenceImagesUpload.array("images", MAX_REFERENCE_IMAGES_PER_REQUEST),
    asyncHandler(async (req: Request, res: Response) => {
        const files = req.files as { path?: string }[] | undefined
        if (!files?.length) {
            throw new BadRequestError("No image files provided")
        }
        const urls = files.map((file) => file.path).filter(Boolean)
        if (urls.length !== files.length) {
            throw new BadRequestError("Failed to upload one or more reference images")
        }
        res.status(200).json({ urls })
    }),
)

generateRoute.post(
    "/generate/image",
    // @ts-ignore
    requireAuth,
    requireGenerationSourceFlag,
    stampAuthedUserId,
    asyncHandler(async (req: Request, res: Response) => {
        const modelKey = (req.body.modelId ?? "FLUX_BASIC") as ModelKey
        validateReferenceImageUrls(modelKey, req.body.referenceImageUrls)
        const isPro = await resolveUserIsPro(authedUserId(req))
        if (!isPro && requiresPro(modelKey)) {
            // Rejected before queueing, so no credits are ever deducted for a gated request.
            const error = new PremiumModelRequiresProError()
            res.status(error.statusCode).json({ error: error.message, code: error.code })
            return
        }
        await enqueueGeneration({ kind: "image", body: req.body, isPro })
        acceptResponse(res)
    }),
)

// Upscale Endpoint
// Fire-and-forget: uploads image, starts background job, returns 202
generateRoute.post(
    "/generate/upscale/image",
    // @ts-ignore
    requireAuth,
    upload.single("image"),
    stampAuthedUserId,
    asyncHandler(async (req: Request, res: Response) => {
        if (!req.file?.path) {
            throw new BadRequestError("No image file provided")
        }
        const props: Props = {
            body: req.body,
            filePath: req.file.path,
            fileName: req.file.filename,
        }
        await enqueueGeneration({
            kind: "upscale",
            props,
            isPro: await resolveUserIsPro(authedUserId(req)),
        })
        acceptResponse(res)
    }),
)

// Revive Endpoint
// Fire-and-forget: uploads image, starts background job, returns 202
generateRoute.post(
    "/generate/revive/image",
    // @ts-ignore
    requireAuth,
    upload.single("image"),
    stampAuthedUserId,
    asyncHandler(async (req: Request, res: Response) => {
        if (!req.file?.path) {
            throw new BadRequestError("No image file provided")
        }
        const props: Props = {
            body: req.body,
            filePath: req.file.path,
            fileName: req.file.filename,
        }
        await enqueueGeneration({
            kind: "revive",
            props,
            isPro: await resolveUserIsPro(authedUserId(req)),
        })
        acceptResponse(res)
    }),
)

// Colorize Endpoint
// Fire-and-forget: uploads image, starts background job, returns 202
generateRoute.post(
    "/generate/colorize/image",
    // @ts-ignore
    requireAuth,
    upload.single("image"),
    stampAuthedUserId,
    asyncHandler(async (req: Request, res: Response) => {
        if (!req.file?.path) {
            throw new BadRequestError("No image file provided")
        }
        const props: Props = {
            body: req.body,
            filePath: req.file.path,
            fileName: req.file.filename,
        }
        await enqueueGeneration({
            kind: "colorize",
            props,
            isPro: await resolveUserIsPro(authedUserId(req)),
        })
        acceptResponse(res)
    }),
)

// Remove Background Endpoint
// Fire-and-forget: uploads image, starts background job, returns 202
generateRoute.post(
    "/generate/remove-bg/image",
    // @ts-ignore
    requireAuth,
    upload.single("image"),
    stampAuthedUserId,
    asyncHandler(async (req: Request, res: Response) => {
        if (!req.file?.path) {
            throw new BadRequestError("No image file provided")
        }
        const props: Props = {
            body: req.body,
            filePath: req.file.path,
            fileName: req.file.filename,
        }
        await enqueueGeneration({
            kind: "remove-bg",
            props,
            isPro: await resolveUserIsPro(authedUserId(req)),
        })
        acceptResponse(res)
    }),
)
