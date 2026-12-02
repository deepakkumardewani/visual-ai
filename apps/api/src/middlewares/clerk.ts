import {
    StrictAuthProp,
    createClerkClient,
    createClerkExpressRequireAuth,
    createClerkExpressWithAuth,
} from "@clerk/clerk-sdk-node"
import { NextFunction, Request, Response } from "express"

import { env } from "../config/env.js"
import { isE2eUser } from "../lib/e2e-user.js"
import { createLogger } from "../lib/logger.js"

/* eslint-disable no-unused-vars */
declare global {
    namespace Express {
        interface Request extends StrictAuthProp {}
    }
}
/* eslint-disable no-unused-vars */

const logger = createLogger("clerk-middleware")

const LOCAL_AND_PROD_PARTIES = [
    "http://localhost:3000",
    "http://localhost:3005",
    "http://127.0.0.1:4173",
    "http://127.0.0.1:4174",
    "https://visual-ai.localhost",
    "http://visual-ai.localhost",
    "https://visual-ai.app",
]

// Deployed origins (e.g. https://staging.visual-ai.app) come from ALLOWED_ORIGINS, like CORS in
// app.ts. Without them Clerk rejects the session token's azp claim and every call is a 401.
const authorizedParties = [...new Set([...LOCAL_AND_PROD_PARTIES, ...env.ALLOWED_ORIGINS])]
const clerkOptions = {
    secretKey: env.CLERK_SECRET_KEY,
    publishableKey: env.CLERK_PUBLISHABLE_KEY,
}
export const clerkClient = createClerkClient(clerkOptions)
export const ClerkExpressRequireAuth = createClerkExpressRequireAuth({
    clerkClient,
})

/** Clerk session JWT must list the web app origin as an authorized party (azp). */
const clerkRequireAuth = ClerkExpressRequireAuth({ authorizedParties })

/** Sent by the web app whenever the browser is driven by automation (navigator.webdriver). */
export const AUTOMATION_HEADER = "x-automated-browser"

/**
 * Automation (Playwright, agent-browser) may only act as an e2e user, which gets the fake
 * Replicate client. Only enforced where e2e users are configured, so prod is never affected.
 * A deliberate spoof of the header is out of scope; this stops mistakes, not attackers.
 */
export function blockAutomatedRealUser(req: Request, res: Response, next: NextFunction) {
    const automated = req.headers[AUTOMATION_HEADER] !== undefined
    if (!automated || env.E2E_USER_IDS.length === 0 || isE2eUser(req.auth?.userId ?? undefined)) {
        return next()
    }
    logger.error({ userId: req.auth?.userId }, "Blocked automated browser on a non-e2e account")
    return res.status(403).json({
        message: "Automated browsers may only use the e2e account. Sign in as the e2e user.",
    })
}

export const requireAuth = (req: Request, res: Response, next: NextFunction) =>
    // @ts-ignore clerk's middleware typing is stricter than express's
    clerkRequireAuth(req, res, (err?: unknown) =>
        err ? next(err) : blockAutomatedRealUser(req, res, next),
    )

const ClerkExpressWithAuth = createClerkExpressWithAuth({ clerkClient })

/** Populates req.auth when a valid session is present but never rejects (public routes that adapt to the user). */
export const optionalAuth = ClerkExpressWithAuth({ authorizedParties })

export const authenticateProgress = async (req: Request, res: Response, next: Function) => {
    const token = req.query.token as string
    try {
        await clerkClient.verifyToken(token, {
            jwtKey: env.CLERK_JWT_KEY,
            authorizedParties,
        })
        next()
        return
    } catch (error) {
        logger.error({ err: error }, "Token verification failed")
        return res.status(401).json({ message: "Unauthorized" })
    }
}
