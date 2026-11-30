import {
    SetFlagRequestSchema,
    type AdminFlagResponse,
    type AdminFlagsResponse,
    type FlagsResponse,
} from "@visual-ai/shared"
import { Router, type Request, type Response } from "express"

import { asyncHandler } from "../lib/async-handler.js"
import { BadRequestError } from "../lib/errors.js"
import { createLogger } from "../lib/logger.js"
import { optionalAuth, requireAuth } from "../middlewares/clerk.js"
import { flagsAdminRateLimiter } from "../middlewares/rate-limit.js"
import { requireAdmin } from "../middlewares/require-admin.js"
import { listAdminFlags, resolveFlagsForUser, setFlagEnabled } from "../services/flag-service.js"

const logger = createLogger("flags-route")

export const flagRoutes = Router()

/** Public: anonymous visitors need flag state too (landing, route guards before sign-in). */
flagRoutes.get(
    "/flags",
    // @ts-ignore
    optionalAuth,
    asyncHandler(async (req: Request, res: Response) => {
        const flags = await resolveFlagsForUser(req.auth?.userId ?? undefined)
        // Flags change on a toggle and the web reads them at load; never let a browser or CDN hold them.
        res.setHeader("Cache-Control", "no-store")
        const body: FlagsResponse = { flags }
        res.status(200).json(body)
    }),
)

const adminGuards = [flagsAdminRateLimiter, requireAuth, requireAdmin]

flagRoutes.get(
    "/admin/flags",
    // @ts-ignore
    ...adminGuards,
    asyncHandler(async (_req: Request, res: Response) => {
        const body: AdminFlagsResponse = { flags: await listAdminFlags() }
        res.status(200).json(body)
    }),
)

flagRoutes.patch(
    "/admin/flags/:key",
    // @ts-ignore
    ...adminGuards,
    asyncHandler(async (req: Request, res: Response) => {
        // requireAdmin already guarantees a listed admin id.
        const userId = req.auth!.userId!
        const parsed = SetFlagRequestSchema.safeParse(req.body)
        if (!parsed.success) {
            throw new BadRequestError(parsed.error.issues[0]?.message ?? "Invalid update")
        }
        const key = String(req.params.key)
        const flag = await setFlagEnabled(key, parsed.data.enabled, userId)
        logger.info({ key, enabled: flag.enabled, userId }, "Flag toggled by admin")
        const body: AdminFlagResponse = { flag }
        res.status(200).json(body)
    }),
)
