import { PLAN, SUBSCRIPTION_STATUS } from "@visual-ai/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PAYMENTS_MESSAGES, SUBSCRIPTION_EVENT_TYPE } from "./constants.js"
import type { NormalizedSubscriptionEvent } from "./types.js"

vi.mock("../config/env.js", () => ({
    env: {
        PAYMENT_RETURN_URL: "https://visual-ai.app/checkout/return",
        LOG_LEVEL: "info",
        NODE_ENV: "test",
    },
}))

const logger = vi.hoisted(() => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }))

vi.mock("../lib/logger.js", () => ({
    createLogger: () => logger,
}))

const mockProvider = vi.hoisted(() => ({
    name: "dodo" as const,
    createSubscriptionCheckout: vi.fn(),
    setSubscriptionCancellation: vi.fn(),
}))

vi.mock("./providerFactory.js", () => ({
    getPaymentProvider: () => mockProvider,
}))

const User = vi.hoisted(() => ({
    findOne: vi.fn(),
    updateOne: vi.fn(),
}))

vi.mock("../models/user.js", () => ({ UserModel: User }))
vi.mock("../models/payment.js", () => ({ PaymentModel: {} }))

import {
    applyEvent,
    cancelSubscription,
    cancelSubscriptionForAccountDeletion,
    createSubscriptionCheckout,
    resumeSubscription,
} from "./service.js"

const FUTURE = new Date("2999-01-01T00:00:00.000Z")
const PAST = new Date("2000-01-01T00:00:00.000Z")

function mockStoredUser(user: unknown) {
    const lean = vi.fn().mockResolvedValue(user)
    const select = vi.fn().mockReturnValue({ lean })
    User.findOne.mockReturnValue({ select })
    return { select }
}

describe("createSubscriptionCheckout", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        mockProvider.createSubscriptionCheckout.mockResolvedValue({
            checkoutUrl: "https://pay.example/sub",
            sessionId: "cks_sub_1",
        })
    })

    it("creates a checkout for a free user and returns to the requested page", async () => {
        const { select } = mockStoredUser({ plan: PLAN.FREE })

        const result = await createSubscriptionCheckout({
            userId: "user_1",
            email: "a@b.com",
            returnPath: "/create/remove_bg",
        })

        expect(result).toEqual({ checkoutUrl: "https://pay.example/sub", sessionId: "cks_sub_1" })
        expect(User.findOne).toHaveBeenCalledWith({ userId: "user_1" })
        expect(select).toHaveBeenCalledWith("plan subscription")
        expect(mockProvider.createSubscriptionCheckout).toHaveBeenCalledWith({
            userId: "user_1",
            email: "a@b.com",
            returnUrl: "https://visual-ai.app/create/remove_bg",
        })
    })

    it("falls back to /create when the requested return path points off-site", async () => {
        mockStoredUser({ plan: PLAN.FREE })

        await createSubscriptionCheckout({ userId: "user_1", returnPath: "//evil.com/create" })

        expect(mockProvider.createSubscriptionCheckout).toHaveBeenCalledWith(
            expect.objectContaining({ returnUrl: "https://visual-ai.app/create" }),
        )
    })

    it("creates a checkout when the user record does not exist", async () => {
        mockStoredUser(null)
        await expect(createSubscriptionCheckout({ userId: "ghost" })).resolves.toMatchObject({
            sessionId: "cks_sub_1",
        })
    })

    it("rejects with AlreadySubscribedError for an active, non-cancelling Pro user", async () => {
        mockStoredUser({
            plan: PLAN.PRO,
            subscription: {
                status: SUBSCRIPTION_STATUS.ACTIVE,
                cancelAtPeriodEnd: false,
                currentPeriodEnd: FUTURE,
            },
        })

        await expect(createSubscriptionCheckout({ userId: "user_1" })).rejects.toMatchObject({
            name: "AlreadySubscribedError",
            message: PAYMENTS_MESSAGES.ALREADY_SUBSCRIBED,
        })
        expect(mockProvider.createSubscriptionCheckout).not.toHaveBeenCalled()
    })

    it("allows resubscribing when the active subscription is set to cancel", async () => {
        mockStoredUser({
            plan: PLAN.PRO,
            subscription: {
                status: SUBSCRIPTION_STATUS.ACTIVE,
                cancelAtPeriodEnd: true,
                currentPeriodEnd: FUTURE,
            },
        })
        await expect(createSubscriptionCheckout({ userId: "user_1" })).resolves.toBeDefined()
    })

    it("allows resubscribing after a cancelled subscription", async () => {
        mockStoredUser({
            plan: PLAN.PRO,
            subscription: {
                status: SUBSCRIPTION_STATUS.CANCELLED,
                cancelAtPeriodEnd: true,
                currentPeriodEnd: FUTURE,
            },
        })
        await expect(createSubscriptionCheckout({ userId: "user_1" })).resolves.toBeDefined()
    })

    it("allows resubscribing after the subscription expired", async () => {
        mockStoredUser({
            plan: PLAN.FREE,
            subscription: { status: SUBSCRIPTION_STATUS.EXPIRED, currentPeriodEnd: PAST },
        })
        await expect(createSubscriptionCheckout({ userId: "user_1" })).resolves.toBeDefined()
    })

    it("wraps provider failures as sanitized ProviderApiError", async () => {
        mockStoredUser({ plan: PLAN.FREE })
        mockProvider.createSubscriptionCheckout.mockRejectedValue(new Error("down sk_live_abc"))

        await expect(createSubscriptionCheckout({ userId: "user_1" })).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "down [redacted]",
        })
    })

    it("does not swallow a failing user lookup", async () => {
        const lean = vi.fn().mockRejectedValue(new Error("mongo offline"))
        User.findOne.mockReturnValue({ select: () => ({ lean }) })

        await expect(createSubscriptionCheckout({ userId: "user_1" })).rejects.toThrow(
            "mongo offline",
        )
        expect(mockProvider.createSubscriptionCheckout).not.toHaveBeenCalled()
    })
})

function subEvent(
    overrides: Partial<NormalizedSubscriptionEvent> = {},
): NormalizedSubscriptionEvent {
    return {
        providerEventId: "wh_sub_1",
        type: SUBSCRIPTION_EVENT_TYPE.ACTIVATED,
        providerSubscriptionId: "sub_1",
        userId: "user_1",
        currentPeriodEnd: new Date("2026-12-01T00:00:00.000Z"),
        occurredAt: new Date("2026-11-01T00:00:00.000Z"),
        ...overrides,
    }
}

const STALE_CLAUSE = {
    $or: [
        { "subscription.lastEventAt": { $exists: false } },
        { "subscription.lastEventAt": { $lt: new Date("2026-11-01T00:00:00.000Z") } },
    ],
}

function owner(subscriptionId: string) {
    return {
        $or: [
            { "subscription.providerSubscriptionId": subscriptionId },
            { "subscription.providerSubscriptionId": { $exists: false } },
        ],
    }
}

describe("applyEvent subscription lifecycle", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        User.updateOne.mockResolvedValue({ modifiedCount: 1 })
    })

    it("activated sets Pro without an owner guard so a new subscription can replace the old", async () => {
        await applyEvent(subEvent())

        expect(User.updateOne).toHaveBeenCalledWith(
            { userId: "user_1", $and: [STALE_CLAUSE] },
            {
                $max: { dailyCredits: 50 },
                $set: {
                    "subscription.providerSubscriptionId": "sub_1",
                    "subscription.lastEventAt": new Date("2026-11-01T00:00:00.000Z"),
                    plan: "pro",
                    "subscription.status": "active",
                    "subscription.currentPeriodEnd": new Date("2026-12-01T00:00:00.000Z"),
                    "subscription.cancelAtPeriodEnd": false,
                },
            },
        )
        expect(logger.info).toHaveBeenCalledWith(
            expect.objectContaining({ subscriptionId: "sub_1", userId: "user_1" }),
            "Subscription event applied",
        )
    })

    it("renewed extends the period end and is guarded by subscription ownership", async () => {
        await applyEvent(
            subEvent({
                type: SUBSCRIPTION_EVENT_TYPE.RENEWED,
                currentPeriodEnd: new Date("2027-01-01T00:00:00.000Z"),
            }),
        )

        const [filter, update] = User.updateOne.mock.calls[0]!
        expect(filter).toEqual({ userId: "user_1", $and: [owner("sub_1"), STALE_CLAUSE] })
        expect(update.$set).toMatchObject({
            plan: "pro",
            "subscription.status": "active",
            "subscription.currentPeriodEnd": new Date("2027-01-01T00:00:00.000Z"),
            "subscription.cancelAtPeriodEnd": false,
        })
    })

    it("cancelled keeps the plan and period end so Pro lasts until the paid term ends", async () => {
        await applyEvent(subEvent({ type: SUBSCRIPTION_EVENT_TYPE.CANCELLED }))

        const update = User.updateOne.mock.calls[0]![1]
        expect(update.$set).toEqual({
            "subscription.providerSubscriptionId": "sub_1",
            "subscription.lastEventAt": new Date("2026-11-01T00:00:00.000Z"),
            "subscription.status": "cancelled",
            "subscription.cancelAtPeriodEnd": true,
        })
        expect(update.$set).not.toHaveProperty("plan")
        expect(update.$set).not.toHaveProperty("subscription.currentPeriodEnd")
    })

    it("payment_failed marks past_due without changing plan", async () => {
        await applyEvent(subEvent({ type: SUBSCRIPTION_EVENT_TYPE.PAYMENT_FAILED }))

        expect(User.updateOne.mock.calls[0]![1].$set).toEqual({
            "subscription.providerSubscriptionId": "sub_1",
            "subscription.lastEventAt": new Date("2026-11-01T00:00:00.000Z"),
            "subscription.status": "past_due",
        })
    })

    it("expired downgrades to free", async () => {
        await applyEvent(subEvent({ type: SUBSCRIPTION_EVENT_TYPE.EXPIRED }))

        expect(User.updateOne.mock.calls[0]![1].$set).toEqual({
            "subscription.providerSubscriptionId": "sub_1",
            "subscription.lastEventAt": new Date("2026-11-01T00:00:00.000Z"),
            plan: "free",
            "subscription.status": "expired",
            "subscription.cancelAtPeriodEnd": false,
        })
    })

    it("skips the write and warns when the event has no userId", async () => {
        await applyEvent(subEvent({ userId: null }))

        expect(User.updateOne).not.toHaveBeenCalled()
        expect(logger.warn).toHaveBeenCalledWith(
            expect.objectContaining({ reason: "missing_user_id" }),
            "Webhook missing userId",
        )
    })

    it("logs an ignored event when the guards match nothing (stale or duplicate)", async () => {
        User.updateOne.mockResolvedValue({ modifiedCount: 0 })

        await applyEvent(subEvent({ type: SUBSCRIPTION_EVENT_TYPE.RENEWED }))

        expect(logger.info).toHaveBeenCalledWith(
            expect.objectContaining({ type: "subscription.renewed" }),
            "Subscription event ignored (stale, duplicate or no user)",
        )
        expect(logger.info).not.toHaveBeenCalledWith(
            expect.anything(),
            "Subscription event applied",
        )
    })
})

describe("cancelSubscription and resumeSubscription", () => {
    const SUB_ID = "sub_123"

    function proUser(cancelAtPeriodEnd: boolean, overrides: Record<string, unknown> = {}) {
        return {
            plan: PLAN.PRO,
            subscription: {
                status: SUBSCRIPTION_STATUS.ACTIVE,
                providerSubscriptionId: SUB_ID,
                cancelAtPeriodEnd,
                currentPeriodEnd: FUTURE,
                ...overrides,
            },
        }
    }

    beforeEach(() => {
        vi.clearAllMocks()
        mockProvider.setSubscriptionCancellation.mockResolvedValue(undefined)
        User.updateOne.mockResolvedValue({ modifiedCount: 1 })
    })

    it("cancels at period end, calls the provider with true and persists locally", async () => {
        const { select } = mockStoredUser(proUser(false))

        const result = await cancelSubscription("user_1")

        expect(result).toEqual({ cancelAtPeriodEnd: true, periodEnd: FUTURE })
        expect(User.findOne).toHaveBeenCalledWith({ userId: "user_1" })
        expect(select).toHaveBeenCalledWith("plan subscription")
        expect(mockProvider.setSubscriptionCancellation).toHaveBeenCalledWith(SUB_ID, true)
        expect(User.updateOne).toHaveBeenCalledWith(
            { userId: "user_1", "subscription.providerSubscriptionId": SUB_ID },
            { $set: { "subscription.cancelAtPeriodEnd": true } },
        )
    })

    it("is a no-op when already cancelling (no provider call, no write)", async () => {
        mockStoredUser(proUser(true))

        const result = await cancelSubscription("user_1")

        expect(result).toEqual({ cancelAtPeriodEnd: true, periodEnd: FUTURE })
        expect(mockProvider.setSubscriptionCancellation).not.toHaveBeenCalled()
        expect(User.updateOne).not.toHaveBeenCalled()
    })

    it("resumes before period end: provider gets false and status is restored to active", async () => {
        mockStoredUser(proUser(true, { status: SUBSCRIPTION_STATUS.CANCELLED }))

        const result = await resumeSubscription("user_1")

        expect(result).toEqual({ cancelAtPeriodEnd: false, periodEnd: FUTURE })
        expect(mockProvider.setSubscriptionCancellation).toHaveBeenCalledWith(SUB_ID, false)
        expect(User.updateOne).toHaveBeenCalledWith(
            {
                userId: "user_1",
                "subscription.providerSubscriptionId": SUB_ID,
                "subscription.status": {
                    $in: [SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.CANCELLED],
                },
            },
            {
                $set: {
                    "subscription.cancelAtPeriodEnd": false,
                    "subscription.status": SUBSCRIPTION_STATUS.ACTIVE,
                },
            },
        )
    })

    it("resume of a past_due subscription is rejected and never lifts it to active", async () => {
        mockStoredUser(proUser(true, { status: SUBSCRIPTION_STATUS.PAST_DUE }))

        await expect(resumeSubscription("user_1")).rejects.toMatchObject({
            name: "NotSubscribedError",
        })

        expect(mockProvider.setSubscriptionCancellation).not.toHaveBeenCalled()
        expect(User.updateOne).not.toHaveBeenCalled()
    })

    it("resume is a no-op when the subscription is not cancelling", async () => {
        mockStoredUser(proUser(false))

        const result = await resumeSubscription("user_1")

        expect(result).toEqual({ cancelAtPeriodEnd: false, periodEnd: FUTURE })
        expect(mockProvider.setSubscriptionCancellation).not.toHaveBeenCalled()
        expect(User.updateOne).not.toHaveBeenCalled()
    })

    it("treats a missing cancelAtPeriodEnd flag as not cancelling and a missing period end as null", async () => {
        mockStoredUser({
            plan: PLAN.PRO,
            subscription: { status: SUBSCRIPTION_STATUS.ACTIVE, providerSubscriptionId: SUB_ID },
        })

        const result = await resumeSubscription("user_1")

        expect(result).toEqual({ cancelAtPeriodEnd: false, periodEnd: null })
    })

    it.each([
        ["a free user", { plan: PLAN.FREE }],
        ["a missing user", null],
        ["a Pro user whose subscription already expired", proUserExpired()],
        [
            "a Pro user with no provider subscription id",
            {
                plan: PLAN.PRO,
                subscription: { status: SUBSCRIPTION_STATUS.ACTIVE, currentPeriodEnd: FUTURE },
            },
        ],
    ])(
        "rejects with NotSubscribedError for %s and never touches the provider",
        async (_label, user) => {
            for (const action of [cancelSubscription, resumeSubscription]) {
                mockStoredUser(user)
                await expect(action("user_1")).rejects.toMatchObject({
                    name: "NotSubscribedError",
                    message: PAYMENTS_MESSAGES.NOT_SUBSCRIBED,
                })
            }
            expect(mockProvider.setSubscriptionCancellation).not.toHaveBeenCalled()
            expect(User.updateOne).not.toHaveBeenCalled()
        },
    )

    it("wraps provider failure as ProviderApiError and leaves local state unchanged", async () => {
        mockStoredUser(proUser(false))
        mockProvider.setSubscriptionCancellation.mockRejectedValue(new Error("dodo down"))

        await expect(cancelSubscription("user_1")).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "dodo down",
        })
        expect(User.updateOne).not.toHaveBeenCalled()
    })

    it("uses the generic provider message for non-Error failures", async () => {
        mockStoredUser(proUser(true))
        mockProvider.setSubscriptionCancellation.mockRejectedValue("boom")

        await expect(resumeSubscription("user_1")).rejects.toMatchObject({
            name: "ProviderApiError",
            message: PAYMENTS_MESSAGES.PROVIDER_REQUEST_FAILED,
        })
        expect(User.updateOne).not.toHaveBeenCalled()
    })

    it("cancelling for account deletion cancels an active subscription", async () => {
        mockStoredUser(proUser(false))

        await expect(cancelSubscriptionForAccountDeletion("user_1")).resolves.toBeUndefined()

        expect(mockProvider.setSubscriptionCancellation).toHaveBeenCalledWith(SUB_ID, true)
    })

    it("account deletion proceeds silently for a free user", async () => {
        mockStoredUser({ plan: PLAN.FREE })

        await expect(cancelSubscriptionForAccountDeletion("user_1")).resolves.toBeUndefined()

        expect(mockProvider.setSubscriptionCancellation).not.toHaveBeenCalled()
    })

    it("account deletion propagates provider failure so the caller can abort", async () => {
        mockStoredUser(proUser(false))
        mockProvider.setSubscriptionCancellation.mockRejectedValue(new Error("dodo down"))

        await expect(cancelSubscriptionForAccountDeletion("user_1")).rejects.toMatchObject({
            name: "ProviderApiError",
        })
    })
})

function proUserExpired() {
    return {
        plan: PLAN.PRO,
        subscription: {
            status: SUBSCRIPTION_STATUS.EXPIRED,
            providerSubscriptionId: "sub_old",
            currentPeriodEnd: PAST,
        },
    }
}
