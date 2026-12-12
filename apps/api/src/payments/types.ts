import type { CreditPack, PackCurrency, PaymentProviderName } from "@visual-ai/shared"
import type { IncomingHttpHeaders } from "http"

import type { NormalizedEventType, PaymentStatus, SubscriptionEventType } from "./constants.js"

export interface CheckoutResult {
    checkoutUrl: string
    sessionId: string
}

export interface NormalizedPaymentEvent {
    providerEventId: string
    type: NormalizedEventType
    providerPaymentId: string
    userId: string | null
    packId: string | null
    /** Currency the server stamped into checkout metadata; null on pre-change (legacy) checkouts. */
    checkoutCurrency: string | null
    /** Total charged, tax included. */
    amountMinor: number
    /** Tax inside `amountMinor`; 0 when the provider reports none. */
    taxMinor: number
    currency: string
    occurredAt: Date
}

export interface NormalizedSubscriptionEvent {
    providerEventId: string
    type: SubscriptionEventType
    providerSubscriptionId: string
    userId: string | null
    /** Provider's next billing date; null when the payload carries none. */
    currentPeriodEnd: Date | null
    occurredAt: Date
}

export type NormalizedWebhookEvent = NormalizedPaymentEvent | NormalizedSubscriptionEvent

export interface PaymentProvider {
    readonly name: PaymentProviderName
    createCheckout(req: {
        userId: string
        pack: CreditPack
        /** Server-decided from the buyer's country; never taken from the client. */
        currency: PackCurrency
        email?: string
        returnUrl: string
    }): Promise<CheckoutResult>
    createSubscriptionCheckout(req: {
        userId: string
        email?: string
        returnUrl: string
    }): Promise<CheckoutResult>
    verifyAndParseWebhook(
        rawBody: Buffer,
        headers: IncomingHttpHeaders,
    ): NormalizedWebhookEvent | null
    /** Schedules (or undoes) cancellation at the end of the paid period. */
    setSubscriptionCancellation(
        providerSubscriptionId: string,
        cancelAtPeriodEnd: boolean,
    ): Promise<void>
    getSessionStatus(sessionId: string): Promise<{
        paymentId: string | null
        status: PaymentStatus
    }>
}
