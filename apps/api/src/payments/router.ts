import { packCurrencyForCountry } from "@visual-ai/shared"
import { Router } from "express"
import type { Request, Response } from "express"

import { asyncHandler } from "../lib/async-handler.js"
import { BadRequestError } from "../lib/errors.js"
import { PAYMENTS_MESSAGES } from "./constants.js"
import { resolveCountry } from "./geo.js"
import { buildPrices } from "./prices.js"
import {
    AlreadySubscribedError,
    NotSubscribedError,
    ProviderApiError,
    UnknownPackError,
} from "./errors.js"
import {
    cancelSubscription,
    createCheckout,
    createSubscriptionCheckout,
    getCheckoutSessionStatus,
    listPaymentsForUser,
    resumeSubscription,
    type SubscriptionCancellationState,
} from "./service.js"

export const paymentsApiRouter = Router()

/** Pricing page is public, so this router is mounted outside requireAuth. */
export const paymentsPublicRouter = Router()

paymentsPublicRouter.get(
    "/payments/prices",
    asyncHandler(async (req: Request, res: Response) => {
        const country = await resolveCountry(req, req.query.country)
        res.status(200).json(buildPrices(country))
    }),
)

function getUserIdOrRespondUnauthorized(req: Request, res: Response): string | undefined {
    const userId = req.auth?.userId
    if (!userId) {
        res.status(401).json({ message: "Unauthorized" })
        return undefined
    }
    return userId
}

function getSessionEmail(req: Request): string | undefined {
    const email = req.auth?.sessionClaims?.email
    return typeof email === "string" ? email : undefined
}

paymentsApiRouter.post(
    "/payments/checkout",
    asyncHandler(async (req: Request, res: Response) => {
        const userId = getUserIdOrRespondUnauthorized(req, res)
        if (!userId) {
            return
        }

        const packId = typeof req.body?.packId === "string" ? req.body.packId : ""
        if (!packId) {
            throw new BadRequestError("packId is required")
        }

        const email = getSessionEmail(req)
        // Same country source as /payments/prices; a client-sent currency is never read.
        const currency = packCurrencyForCountry(await resolveCountry(req, req.query.country))

        try {
            const result = await createCheckout({
                userId,
                packId,
                currency,
                email,
                returnPath: req.body?.returnPath,
            })
            res.status(201).json(result)
        } catch (error) {
            if (error instanceof UnknownPackError) {
                throw new BadRequestError(error.message)
            }
            if (error instanceof ProviderApiError) {
                res.status(502).json({ message: PAYMENTS_MESSAGES.PROVIDER_UNAVAILABLE })
                return
            }
            throw error
        }
    }),
)

paymentsApiRouter.post(
    "/payments/subscribe",
    asyncHandler(async (req: Request, res: Response) => {
        const userId = getUserIdOrRespondUnauthorized(req, res)
        if (!userId) {
            return
        }

        const email = getSessionEmail(req)

        try {
            const result = await createSubscriptionCheckout({
                userId,
                email,
                returnPath: req.body?.returnPath,
            })
            res.status(201).json(result)
        } catch (error) {
            if (error instanceof AlreadySubscribedError) {
                res.status(409).json({ message: error.message })
                return
            }
            if (error instanceof ProviderApiError) {
                res.status(502).json({ message: PAYMENTS_MESSAGES.PROVIDER_UNAVAILABLE })
                return
            }
            throw error
        }
    }),
)

paymentsApiRouter.get(
    "/payments",
    asyncHandler(async (req: Request, res: Response) => {
        const userId = getUserIdOrRespondUnauthorized(req, res)
        if (!userId) {
            return
        }

        const payments = await listPaymentsForUser(userId)
        res.status(200).json({ payments })
    }),
)

paymentsApiRouter.get(
    "/payments/checkout/:sessionId/status",
    asyncHandler(async (req: Request, res: Response) => {
        const userId = getUserIdOrRespondUnauthorized(req, res)
        if (!userId) {
            return
        }

        const sessionId = String(req.params.sessionId)
        try {
            const status = await getCheckoutSessionStatus(userId, sessionId)
            res.status(200).json(status)
        } catch (error) {
            if (error instanceof ProviderApiError) {
                res.status(502).json({ message: PAYMENTS_MESSAGES.PROVIDER_UNAVAILABLE })
                return
            }
            throw error
        }
    }),
)

function subscriptionCancellationRoute(
    action: (userId: string) => Promise<SubscriptionCancellationState>,
) {
    return asyncHandler(async (req: Request, res: Response) => {
        const userId = getUserIdOrRespondUnauthorized(req, res)
        if (!userId) {
            return
        }

        try {
            res.status(200).json(await action(userId))
        } catch (error) {
            if (error instanceof NotSubscribedError) {
                res.status(409).json({ message: error.message })
                return
            }
            if (error instanceof ProviderApiError) {
                res.status(502).json({ message: PAYMENTS_MESSAGES.PROVIDER_UNAVAILABLE })
                return
            }
            throw error
        }
    })
}

paymentsApiRouter.post(
    "/payments/subscription/cancel",
    subscriptionCancellationRoute(cancelSubscription),
)
paymentsApiRouter.post(
    "/payments/subscription/resume",
    subscriptionCancellationRoute(resumeSubscription),
)
