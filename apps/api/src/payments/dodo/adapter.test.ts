import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { describe, expect, it, vi } from "vitest"

const mockEnv = vi.hoisted(() => ({
    DODO_PRODUCT_ID_PRO: "pdt_env_pro",
    DODO_PRODUCT_ID_PACK_300_USD: "pdt_from_env_300_usd",
    DODO_PRODUCT_ID_PACK_300_INR: "pdt_from_env_300_inr",
}))

vi.mock("../../config/env.js", () => ({
    env: mockEnv,
}))

const createDodoClient = vi.hoisted(() => vi.fn())

vi.mock("./client.js", () => ({
    createDodoClient,
}))

import { CREDIT_PACKS } from "@visual-ai/shared"

import { PAYMENT_STATUS, WEBHOOK_HEADERS } from "../constants.js"
import { InvalidSignatureError, ProviderApiError } from "../errors.js"
import { createDodoPaymentProvider } from "./adapter.js"

const pack300 = CREDIT_PACKS[0]!

function makeMockClient() {
    return {
        checkoutSessions: {
            create: vi.fn(),
            retrieve: vi.fn(),
        },
        subscriptions: {
            update: vi.fn(),
        },
        webhooks: {
            unwrap: vi.fn(),
        },
    }
}

describe("createDodoPaymentProvider", () => {
    it("sends product id from env mapping, metadata, return URL, and optional email", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockResolvedValue({
            checkout_url: "https://checkout.example/session",
            session_id: "cks_abc",
        })

        const provider = createDodoPaymentProvider(client as never)
        const result = await provider.createCheckout({
            userId: "user_1",
            pack: pack300,
            currency: "USD",
            email: "buyer@example.com",
            returnUrl: "https://app.example/return",
        })

        expect(result).toEqual({
            checkoutUrl: "https://checkout.example/session",
            sessionId: "cks_abc",
        })
        expect(client.checkoutSessions.create).toHaveBeenCalledWith({
            product_cart: [{ product_id: "pdt_from_env_300_usd", quantity: 1 }],
            metadata: { userId: "user_1", packId: "pack_300", currency: "USD" },
            customer: { email: "buyer@example.com" },
            billing_currency: "USD",
            feature_flags: { allow_currency_selection: false },
            return_url: "https://app.example/return",
        })
        const payload = client.checkoutSessions.create.mock.calls[0]![0] as Record<string, unknown>
        expect(payload).not.toHaveProperty("price")
        expect(payload).not.toHaveProperty("credits")
        expect(JSON.stringify(payload)).not.toMatch(/99999/)
    })

    it("pins an INR pack checkout to the INR product, INR billing and an Indian address", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockResolvedValue({
            checkout_url: "https://checkout.example/inr",
            session_id: "cks_inr",
        })

        const provider = createDodoPaymentProvider(client as never)
        await provider.createCheckout({
            userId: "user_in",
            pack: pack300,
            currency: "INR",
            returnUrl: "https://app.example/return",
        })

        expect(client.checkoutSessions.create).toHaveBeenCalledWith({
            product_cart: [{ product_id: "pdt_from_env_300_inr", quantity: 1 }],
            metadata: { userId: "user_in", packId: "pack_300", currency: "INR" },
            billing_currency: "INR",
            feature_flags: { allow_currency_selection: false },
            billing_address: { country: "IN" },
            return_url: "https://app.example/return",
        })
    })

    it("creates a subscription session from the Pro product id with only userId metadata", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockResolvedValue({
            checkout_url: "https://checkout.example/sub",
            session_id: "cks_sub",
        })

        const provider = createDodoPaymentProvider(client as never)
        const result = await provider.createSubscriptionCheckout({
            userId: "user_1",
            email: "pro@example.com",
            returnUrl: "https://app.example/return",
        })

        expect(result).toEqual({
            checkoutUrl: "https://checkout.example/sub",
            sessionId: "cks_sub",
        })
        expect(client.checkoutSessions.create).toHaveBeenCalledWith({
            product_cart: [{ product_id: "pdt_env_pro", quantity: 1 }],
            metadata: { userId: "user_1" },
            customer: { email: "pro@example.com" },
            return_url: "https://app.example/return",
        })
    })

    it("wraps subscription checkout SDK failures as sanitized ProviderApiError", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockRejectedValue(new Error("boom sk_live_secret"))

        const provider = createDodoPaymentProvider(client as never)
        await expect(
            provider.createSubscriptionCheckout({
                userId: "user_1",
                returnUrl: "https://app.example/return",
            }),
        ).rejects.toMatchObject({ name: "ProviderApiError", message: "boom [redacted]" })
    })

    it("uses the default message when subscription rejection is not an Error", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockRejectedValue("nope")

        const provider = createDodoPaymentProvider(client as never)
        await expect(
            provider.createSubscriptionCheckout({
                userId: "user_1",
                returnUrl: "https://app.example/return",
            }),
        ).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "Dodo subscription checkout creation failed",
        })
    })

    it("omits customer when email is not provided", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockResolvedValue({
            checkout_url: "https://checkout.example/session",
            session_id: "cks_no_email",
        })

        const provider = createDodoPaymentProvider(client as never)
        await provider.createCheckout({
            userId: "user_2",
            pack: pack300,
            currency: "USD",
            returnUrl: "https://app.example/return",
        })

        const payload = client.checkoutSessions.create.mock.calls[0]![0] as Record<string, unknown>
        expect(payload).not.toHaveProperty("customer")
    })

    it("throws ProviderApiError when checkout response is incomplete", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockResolvedValue({
            checkout_url: "",
            session_id: "cks_partial",
        })

        const provider = createDodoPaymentProvider(client as never)
        await expect(
            provider.createCheckout({
                userId: "user_1",
                pack: pack300,
                currency: "USD",
                returnUrl: "https://app.example/return",
            }),
        ).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "Checkout session missing checkout URL or session id",
        })
    })

    it("wraps SDK failures as ProviderApiError without leaking key material", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockRejectedValue(
            new Error("request failed sk_live_supersecret token"),
        )

        const provider = createDodoPaymentProvider(client as never)
        await expect(
            provider.createCheckout({
                userId: "user_1",
                pack: pack300,
                currency: "USD",
                returnUrl: "https://app.example/return",
            }),
        ).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "request failed [redacted] token",
        })
    })

    it("rethrows ProviderApiError from createCheckout", async () => {
        const client = makeMockClient()
        const original = new ProviderApiError("already sanitized")
        client.checkoutSessions.create.mockRejectedValue(original)

        const provider = createDodoPaymentProvider(client as never)
        await expect(
            provider.createCheckout({
                userId: "user_1",
                pack: pack300,
                currency: "USD",
                returnUrl: "https://app.example/return",
            }),
        ).rejects.toBe(original)
    })

    it("maps retrieve payment_status values to internal status", async () => {
        const client = makeMockClient()
        const provider = createDodoPaymentProvider(client as never)

        const cases: Array<[string, string]> = [
            ["succeeded", PAYMENT_STATUS.COMPLETED],
            ["paid", PAYMENT_STATUS.COMPLETED],
            ["failed", PAYMENT_STATUS.FAILED],
            ["cancelled", PAYMENT_STATUS.FAILED],
            ["processing", PAYMENT_STATUS.PENDING],
        ]

        for (const [paymentStatus, expected] of cases) {
            client.checkoutSessions.retrieve.mockResolvedValueOnce({
                payment_id: "pay_1",
                payment_status: paymentStatus,
            })
            const status = await provider.getSessionStatus("cks_1")
            expect(status).toEqual({ paymentId: "pay_1", status: expected })
        }
    })

    it("treats non-string payment_id as null", async () => {
        const client = makeMockClient()
        client.checkoutSessions.retrieve.mockResolvedValue({
            payment_id: 123,
            payment_status: "succeeded",
        })
        const provider = createDodoPaymentProvider(client as never)
        const status = await provider.getSessionStatus("cks_1")
        expect(status.paymentId).toBeNull()
        expect(status.status).toBe(PAYMENT_STATUS.COMPLETED)
    })

    it.each([true, false])(
        "sets cancel_at_next_billing_date to %s on the Dodo subscription",
        async (cancelAtPeriodEnd) => {
            const client = makeMockClient()
            client.subscriptions.update.mockResolvedValue({})

            const provider = createDodoPaymentProvider(client as never)
            await provider.setSubscriptionCancellation("sub_1", cancelAtPeriodEnd)

            expect(client.subscriptions.update).toHaveBeenCalledWith("sub_1", {
                cancel_at_next_billing_date: cancelAtPeriodEnd,
            })
        },
    )

    it("wraps subscription update failures as ProviderApiError", async () => {
        const client = makeMockClient()
        client.subscriptions.update.mockRejectedValue(new Error("dodo 500"))

        const provider = createDodoPaymentProvider(client as never)
        await expect(provider.setSubscriptionCancellation("sub_1", true)).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "dodo 500",
        })
    })

    it("uses the default message when the subscription update rejection is not an Error", async () => {
        const client = makeMockClient()
        client.subscriptions.update.mockRejectedValue("broken")

        const provider = createDodoPaymentProvider(client as never)
        await expect(provider.setSubscriptionCancellation("sub_1", false)).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "Dodo subscription cancellation update failed",
        })
    })

    it("wraps retrieve failures as ProviderApiError", async () => {
        const client = makeMockClient()
        client.checkoutSessions.retrieve.mockRejectedValue(new Error("network down"))

        const provider = createDodoPaymentProvider(client as never)
        await expect(provider.getSessionStatus("cks_missing")).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "network down",
        })
    })

    it("uses default message when retrieve rejection is not an Error", async () => {
        const client = makeMockClient()
        client.checkoutSessions.retrieve.mockRejectedValue("broken")

        const provider = createDodoPaymentProvider(client as never)
        await expect(provider.getSessionStatus("cks_missing")).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "Dodo checkout session retrieve failed",
        })
    })

    it("uses default message when create rejection is not an Error", async () => {
        const client = makeMockClient()
        client.checkoutSessions.create.mockRejectedValue(null)

        const provider = createDodoPaymentProvider(client as never)
        await expect(
            provider.createCheckout({
                userId: "user_1",
                pack: pack300,
                currency: "USD",
                returnUrl: "https://app.example/return",
            }),
        ).rejects.toMatchObject({
            name: "ProviderApiError",
            message: "Dodo checkout session creation failed",
        })
    })

    it("verifyAndParseWebhook throws InvalidSignatureError without webhook headers", () => {
        const provider = createDodoPaymentProvider(makeMockClient() as never)
        expect(() => provider.verifyAndParseWebhook(Buffer.from("{}"), {})).toThrow(
            InvalidSignatureError,
        )
    })

    it("skips undefined header values and joins array header values", () => {
        const client = makeMockClient()
        client.webhooks.unwrap.mockReturnValue({
            type: "payment.succeeded",
            data: {
                payment_id: "pay_hdr",
                total_amount: 13_000,
                metadata: { userId: "u1", packId: "pack_300" },
            },
        })

        const provider = createDodoPaymentProvider(client as never)
        const headers = {
            [WEBHOOK_HEADERS.ID]: ["msg_a", "msg_b"],
            [WEBHOOK_HEADERS.TIMESTAMP]: "1700000000",
            [WEBHOOK_HEADERS.SIGNATURE]: "v1,sig",
            "x-ignored": undefined,
        }

        provider.verifyAndParseWebhook(Buffer.from("{}"), headers as never)

        expect(client.webhooks.unwrap).toHaveBeenCalledWith("{}", {
            headers: expect.objectContaining({
                [WEBHOOK_HEADERS.ID]: "msg_a,msg_b",
            }),
        })
        expect(client.webhooks.unwrap.mock.calls[0]![1].headers).not.toHaveProperty("x-ignored")
    })

    it("builds a provider with createDodoClient when no client is injected", async () => {
        const client = makeMockClient()
        createDodoClient.mockReturnValue(client as never)
        client.checkoutSessions.create.mockResolvedValue({
            checkout_url: "https://checkout.example/injected",
            session_id: "cks_default_client",
        })

        const provider = createDodoPaymentProvider()
        await provider.createCheckout({
            userId: "user_default",
            pack: pack300,
            currency: "USD",
            returnUrl: "https://app.example/return",
        })

        expect(createDodoClient).toHaveBeenCalledOnce()
    })
})

describe("dodopayments import architecture guard", () => {
    it("allows dodopayments only under payments/dodo/", () => {
        const apiSrc = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
        const offenders: string[] = []

        function walk(dir: string) {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name)
                if (entry.isDirectory()) {
                    if (entry.name === "node_modules") continue
                    walk(full)
                    continue
                }
                if (!entry.name.endsWith(".ts") || entry.name.endsWith(".test.ts")) continue
                const rel = path.relative(apiSrc, full).replace(/\\/g, "/")
                if (rel.startsWith("payments/dodo/")) continue
                const text = fs.readFileSync(full, "utf8")
                if (
                    /from\s+["']dodopayments["']/.test(text) ||
                    /require\s*\(\s*["']dodopayments["']\s*\)/.test(text)
                ) {
                    offenders.push(rel)
                }
            }
        }

        walk(apiSrc)
        expect(offenders).toEqual([])
    })
})
