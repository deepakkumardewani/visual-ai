import type { FeatureFlagKey } from "@visual-ai/shared"
import type { NextFunction, Request, Response } from "express"

import { createLogger } from "../lib/logger.js"
import { resolveFlagsForUser } from "../services/flag-service.js"

const logger = createLogger("require-flag")

/** Same body as the app's catch-all 404, so a gated route is indistinguishable from a missing one. */
const NOT_FOUND_BODY = { message: "404 - Not Found" }

/**
 * 404s unless at least one of the flags is ON. No admin bypass; only the e2e user sees every
 * flag ON (resolved inside the flag service). Fails closed on any lookup error.
 * Must run after requireAuth so req.auth is the verified identity.
 */
export function requireAnyFlag(keys: readonly FeatureFlagKey[]) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const states = await resolveFlagsForUser(req.auth?.userId)
            if (keys.some((key) => states[key])) {
                next()
                return
            }
        } catch (err) {
            logger.error({ err, keys }, "Flag check failed, denying the request")
        }
        res.status(404).json(NOT_FOUND_BODY)
    }
}

export function requireFlag(key: FeatureFlagKey) {
    return requireAnyFlag([key])
}
