import { beforeEach, describe, expect, it, vi } from "vitest"
import { CURRENT_INTRO_VERSION, REFERRAL_BONUS } from "@visual-ai/shared"

const {
    find,
    findOne,
    findById,
    findOneAndUpdate,
    deleteOne,
    deleteClerkUserData,
    deleteCloudinaryUserData,
    ensureUserFromClerk,
    cancelSubscriptionForAccountDeletion,
    sendMail,
    createTransport,
} = vi.hoisted(() => {
    const sendMail = vi.fn()
    return {
        find: vi.fn(),
        findOne: vi.fn(),
        findById: vi.fn(),
        findOneAndUpdate: vi.fn(),
        deleteOne: vi.fn(),
        deleteClerkUserData: vi.fn(),
        deleteCloudinaryUserData: vi.fn(),
        ensureUserFromClerk: vi.fn(),
        cancelSubscriptionForAccountDeletion: vi.fn(),
        sendMail,
        createTransport: vi.fn(() => ({ sendMail })),
    }
})

vi.mock("../config/env.js", () => ({
    env: {
        EMAIL_USER: "support@visual-ai.app",
        EMAIL_PASSWORD: "mail-pass",
    },
}))

vi.mock("../models/user.js", () => ({
    UserModel: {
        find: (...args: any[]) => Reflect.apply(find, undefined, args),
        findOne: (...args: any[]) => Reflect.apply(findOne, undefined, args),
        findById: (...args: any[]) => Reflect.apply(findById, undefined, args),
        findOneAndUpdate: (...args: any[]) => Reflect.apply(findOneAndUpdate, undefined, args),
        deleteOne: (...args: any[]) => Reflect.apply(deleteOne, undefined, args),
    },
}))

vi.mock("../lib/logger.js", () => ({ createLogger: () => ({ info: vi.fn(), error: vi.fn() }) }))

vi.mock("../payments/service.js", () => ({
    cancelSubscriptionForAccountDeletion: (...args: any[]) =>
        Reflect.apply(cancelSubscriptionForAccountDeletion, undefined, args),
}))

vi.mock("../services/user-service.js", () => ({
    deleteClerkUserData: (...args: any[]) => Reflect.apply(deleteClerkUserData, undefined, args),
    ensureUserFromClerk: (...args: any[]) => Reflect.apply(ensureUserFromClerk, undefined, args),
}))

vi.mock("../services/cloudinary-service.js", () => ({
    deleteCloudinaryUserData: (...args: any[]) =>
        Reflect.apply(deleteCloudinaryUserData, undefined, args),
}))

// multer.test.ts is imported below; it needs the real purpose limits and size error.
vi.mock("../lib/media-upload.js", async () => {
    const actual =
        await vi.importActual<typeof import("../lib/media-upload.js")>("../lib/media-upload.js")
    return {
        maxBytesForKind: actual.maxBytesForKind,
        uploadTooLargeError: actual.uploadTooLargeError,
    }
})

vi.mock("nodemailer", () => ({
    default: {
        createTransport: (...args: any[]) => Reflect.apply(createTransport, undefined, args),
    },
}))

import { ProviderApiError } from "../payments/errors.js"
import { userRoutes } from "./users.js"

function findHandler(path: string, method: string) {
    const layer = (userRoutes as any).stack.find(
        (item: any) => item.route?.path === path && item.route.methods[method],
    )
    if (!layer) {
        throw new Error(`Missing ${method.toUpperCase()} ${path}`)
    }
    return layer.route!.stack[0].handle
}

function mockRes() {
    return {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
        send: vi.fn().mockReturnThis(),
    }
}

async function invoke(handler: Function, req: any, res: any = mockRes()) {
    const next = vi.fn()
    handler(req, res, next)
    await new Promise((resolve) => setImmediate(resolve))
    await new Promise((resolve) => setImmediate(resolve))
    return { res, next }
}

function expectHttpError(next: ReturnType<typeof vi.fn>, name: string, message: string) {
    expect(next).toHaveBeenCalled()
    const error = next.mock.calls[0][0]
    expect(error.name).toBe(name)
    expect(error.message).toBe(message)
    expect(error.statusCode).toBeGreaterThanOrEqual(400)
}

// Stands in for a mongoose document, which the route flattens via toObject().
const withToObject = <T extends object>(doc: T) => ({ ...doc, toObject: () => ({ ...doc }) })

describe("userRoutes", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        createTransport.mockReturnValue({ sendMail })
    })

    it("lists all users", async () => {
        const users = [{ userId: "u1" }]
        find.mockResolvedValue(users)

        const { res } = await invoke(findHandler("/users", "get"), {})

        expect(find).toHaveBeenCalled()
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith(users)
    })

    it("returns a user by id", async () => {
        const user = withToObject({ userId: "u1", userName: "ada" })
        findOne.mockResolvedValue(user)

        const { res } = await invoke(findHandler("/users/:id", "get"), { params: { id: "u1" } })

        expect(findOne).toHaveBeenCalledWith({ userId: "u1" }, { collection: 0, activities: 0 })
        expect(res.json).toHaveBeenCalledWith({
            userId: "u1",
            userName: "ada",
            plan: "free",
            periodEnd: null,
            cancelAtPeriodEnd: false,
        })
    })

    it("reports pro with period end and cancel flag for an active subscriber, hiding the subscription subdoc", async () => {
        const periodEnd = new Date("2099-01-01T00:00:00.000Z")
        findOne.mockResolvedValue(
            withToObject({
                userId: "u-pro",
                plan: "pro",
                subscription: {
                    status: "active",
                    currentPeriodEnd: periodEnd,
                    cancelAtPeriodEnd: true,
                },
            }),
        )

        const { res } = await invoke(findHandler("/users/:id", "get"), { params: { id: "u-pro" } })

        const body = res.json.mock.calls[0][0]
        expect(body).toMatchObject({
            userId: "u-pro",
            plan: "pro",
            periodEnd,
            cancelAtPeriodEnd: true,
        })
        expect(body).not.toHaveProperty("subscription")
    })

    it("reports free for a legacy user with no plan fields", async () => {
        findOne.mockResolvedValue(withToObject({ userId: "legacy" }))

        const { res } = await invoke(findHandler("/users/:id", "get"), {
            params: { id: "legacy" },
        })

        expect(res.json).toHaveBeenCalledWith({
            userId: "legacy",
            plan: "free",
            periodEnd: null,
            cancelAtPeriodEnd: false,
        })
    })

    it("reports free when a stored pro plan has an expired past_due subscription", async () => {
        const periodEnd = new Date("2000-01-01T00:00:00.000Z")
        findOne.mockResolvedValue(
            withToObject({
                userId: "lapsed",
                plan: "pro",
                subscription: { status: "past_due", currentPeriodEnd: periodEnd },
            }),
        )

        const { res } = await invoke(findHandler("/users/:id", "get"), {
            params: { id: "lapsed" },
        })

        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ plan: "free", periodEnd, cancelAtPeriodEnd: false }),
        )
    })

    it("does not register the removed plan route", () => {
        const paths = (userRoutes as any).stack
            .filter((item: any) => item.route)
            .map((item: any) => item.route.path as string)

        expect(paths.filter((path: string) => /plan/i.test(path))).toEqual([])
        expect(() => findHandler("/users/:id/plan", "put")).toThrow("Missing PUT /users/:id/plan")
        expect(() => findHandler("/users/:id/plan", "post")).toThrow("Missing POST")
    })

    it("throws NotFoundError when the user id does not exist", async () => {
        findOne.mockResolvedValue(null)

        const { next } = await invoke(findHandler("/users/:id", "get"), {
            params: { id: "missing" },
        })

        expectHttpError(next, "NotFoundError", "User not found")
    })

    it("creates the user from Clerk when the requester fetches their own missing profile", async () => {
        const created = withToObject({ userId: "u-new", userName: "new" })
        findOne.mockResolvedValueOnce(null)
        ensureUserFromClerk.mockResolvedValue(created)

        const { res } = await invoke(findHandler("/users/:id", "get"), {
            params: { id: "u-new" },
            auth: { userId: "u-new" },
        })

        expect(ensureUserFromClerk).toHaveBeenCalledWith("u-new", { collection: 0, activities: 0 })
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ userId: "u-new", plan: "free" }),
        )
    })

    it("returns populated history for an existing user", async () => {
        const history = [{ _id: "h1" }]
        findById.mockReturnValue({
            populate: vi.fn().mockResolvedValue({ history }),
        })

        const { res } = await invoke(findHandler("/users/history", "get"), {
            query: { userId: "u1" },
        })

        expect(findById).toHaveBeenCalledWith("u1")
        expect(res.json).toHaveBeenCalledWith(history)
    })

    it("throws NotFoundError when history user is missing", async () => {
        findById.mockReturnValue({
            populate: vi.fn().mockResolvedValue(null),
        })

        const { next } = await invoke(findHandler("/users/history", "get"), {
            query: { userId: "missing" },
        })

        expectHttpError(next, "NotFoundError", "User not found")
    })

    it("deletes mongo, cloudinary, and clerk data for the authenticated user", async () => {
        deleteOne.mockResolvedValue({ deletedCount: 1 })
        deleteCloudinaryUserData.mockResolvedValue(undefined)
        deleteClerkUserData.mockResolvedValue(undefined)

        const { res } = await invoke(findHandler("/users/:id", "delete"), {
            params: { id: "u1" },
            auth: { userId: "u1" },
        })

        expect(deleteOne).toHaveBeenCalledWith({ userId: "u1" })
        expect(deleteCloudinaryUserData).toHaveBeenCalledWith("u1")
        expect(deleteClerkUserData).toHaveBeenCalledWith("u1")
        expect(res.json).toHaveBeenCalledWith({ message: "User deleted successfully" })
    })

    it("cancels the subscription before deleting the user", async () => {
        cancelSubscriptionForAccountDeletion.mockResolvedValue(undefined)
        deleteOne.mockResolvedValue({ deletedCount: 1 })

        await invoke(findHandler("/users/:id", "delete"), {
            params: { id: "u1" },
            auth: { userId: "u1" },
        })

        expect(cancelSubscriptionForAccountDeletion).toHaveBeenCalledWith("u1")
        expect(cancelSubscriptionForAccountDeletion.mock.invocationCallOrder[0]).toBeLessThan(
            deleteOne.mock.invocationCallOrder[0],
        )
    })

    it("aborts the delete with 502 when the provider cancel fails", async () => {
        cancelSubscriptionForAccountDeletion.mockRejectedValue(new ProviderApiError("down"))

        const { res } = await invoke(findHandler("/users/:id", "delete"), {
            params: { id: "u1" },
            auth: { userId: "u1" },
        })

        expect(res.status).toHaveBeenCalledWith(502)
        expect(deleteOne).not.toHaveBeenCalled()
        expect(deleteClerkUserData).not.toHaveBeenCalled()
    })

    it("rejects deleting another account with 403 and touches nothing", async () => {
        const { next } = await invoke(findHandler("/users/:id", "delete"), {
            params: { id: "victim" },
            auth: { userId: "attacker" },
        })

        expectHttpError(next, "ForbiddenError", "You can only delete your own account")
        expect(cancelSubscriptionForAccountDeletion).not.toHaveBeenCalled()
        expect(deleteOne).not.toHaveBeenCalled()
    })

    it("rejects an unauthenticated delete", async () => {
        const { next } = await invoke(findHandler("/users/:id", "delete"), {
            params: { id: "u1" },
        })

        expectHttpError(next, "UnauthorizedError", "Unauthorized")
        expect(deleteOne).not.toHaveBeenCalled()
    })

    it("returns the seenIntroVersion field on the profile GET", async () => {
        findOne.mockResolvedValue(
            withToObject({ userId: "u1", seenIntroVersion: CURRENT_INTRO_VERSION }),
        )

        const { res } = await invoke(findHandler("/users/:id", "get"), { params: { id: "u1" } })

        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ seenIntroVersion: CURRENT_INTRO_VERSION }),
        )
    })

    it("returns a null seenIntroVersion for a user who has not seen the intro", async () => {
        findOne.mockResolvedValue(withToObject({ userId: "u1", seenIntroVersion: null }))

        const { res } = await invoke(findHandler("/users/:id", "get"), { params: { id: "u1" } })

        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ userId: "u1", seenIntroVersion: null }),
        )
    })

    it("records a known intro version for the authenticated caller", async () => {
        findOneAndUpdate.mockResolvedValue({ seenIntroVersion: CURRENT_INTRO_VERSION })

        const { res, next } = await invoke(findHandler("/users/intro-seen", "put"), {
            auth: { userId: "caller" },
            body: { version: CURRENT_INTRO_VERSION },
        })

        expect(next).not.toHaveBeenCalled()
        expect(findOneAndUpdate).toHaveBeenCalledWith(
            { userId: "caller" },
            { seenIntroVersion: CURRENT_INTRO_VERSION },
            { new: true },
        )
        expect(res.status).toHaveBeenCalledWith(200)
        expect(res.json).toHaveBeenCalledWith({ seenIntroVersion: CURRENT_INTRO_VERSION })
    })

    it("ignores a spoofed userId in the intro-seen body and writes only the caller", async () => {
        findOneAndUpdate.mockResolvedValue({ seenIntroVersion: CURRENT_INTRO_VERSION })

        await invoke(findHandler("/users/intro-seen", "put"), {
            auth: { userId: "caller" },
            body: { version: CURRENT_INTRO_VERSION, userId: "victim" },
        })

        expect(findOneAndUpdate).toHaveBeenCalledTimes(1)
        expect(findOneAndUpdate.mock.calls[0][0]).toEqual({ userId: "caller" })
    })

    it.each([
        ["an unknown version", { version: "v999" }],
        ["a non-string version", { version: 2 }],
        ["a missing version", {}],
        ["an absent body", undefined],
    ])("rejects intro-seen with %s and does not write", async (_label, body) => {
        const { next } = await invoke(findHandler("/users/intro-seen", "put"), {
            auth: { userId: "caller" },
            body,
        })

        expectHttpError(next, "BadRequestError", "Unknown intro version")
        expect(next.mock.calls[0][0].statusCode).toBe(400)
        expect(findOneAndUpdate).not.toHaveBeenCalled()
    })

    it("throws NotFoundError when the intro-seen caller has no user record", async () => {
        findOneAndUpdate.mockResolvedValue(null)

        const { next } = await invoke(findHandler("/users/intro-seen", "put"), {
            auth: { userId: "caller" },
            body: { version: CURRENT_INTRO_VERSION },
        })

        expectHttpError(next, "NotFoundError", "User not found")
    })

    it("rejects a username update without a username", async () => {
        const { next } = await invoke(findHandler("/users/username", "put"), {
            body: { userId: "u1" },
        })

        expectHttpError(next, "BadRequestError", "Username is required")
    })

    it("rejects a username that already belongs to another user", async () => {
        findOne.mockResolvedValue({ userId: "other", userName: "ada" })

        const { next } = await invoke(findHandler("/users/username", "put"), {
            body: { userId: "u1", userName: "ada" },
        })

        expectHttpError(next, "BadRequestError", "Username already exists")
    })

    it("updates a username when it is available", async () => {
        findOne.mockResolvedValue(null)
        const updatedUser = { userId: "u1", userName: "ada" }
        findOneAndUpdate.mockResolvedValue(updatedUser)

        const { res } = await invoke(findHandler("/users/username", "put"), {
            body: { userId: "u1", userName: "ada" },
        })

        expect(findOneAndUpdate).toHaveBeenCalledWith(
            { userId: "u1" },
            { userName: "ada" },
            { new: true },
        )
        expect(res.json).toHaveBeenCalledWith({
            message: "Username updated successfully",
            user: updatedUser,
        })
    })

    it("throws NotFoundError when the username target user is missing", async () => {
        findOne.mockResolvedValue({ userId: "u1", userName: "ada" })
        findOneAndUpdate.mockResolvedValue(null)

        const { next } = await invoke(findHandler("/users/username", "put"), {
            body: { userId: "u1", userName: "ada" },
        })

        expectHttpError(next, "NotFoundError", "User not found")
    })

    it("rejects a full name update when either name is missing", async () => {
        const { next } = await invoke(findHandler("/users/fullname", "put"), {
            body: { userId: "u1", firstName: "Ada" },
        })

        expectHttpError(next, "BadRequestError", "Both first name and last name are required")
    })

    it("rejects a full name already used by another user", async () => {
        findOne.mockResolvedValue({ userId: "other", fullName: "Ada Lovelace" })

        const { next } = await invoke(findHandler("/users/fullname", "put"), {
            body: { userId: "u1", firstName: "Ada", lastName: "Lovelace" },
        })

        expectHttpError(next, "BadRequestError", "A user with this full name already exists")
    })

    it("updates first, last, and full name together", async () => {
        findOne.mockResolvedValue(null)
        const updatedUser = { userId: "u1", fullName: "Ada Lovelace" }
        findOneAndUpdate.mockResolvedValue(updatedUser)

        const { res } = await invoke(findHandler("/users/fullname", "put"), {
            body: { userId: "u1", firstName: "Ada", lastName: "Lovelace" },
        })

        expect(findOneAndUpdate).toHaveBeenCalledWith(
            { userId: "u1" },
            { firstName: "Ada", lastName: "Lovelace", fullName: "Ada Lovelace" },
            { new: true },
        )
        expect(res.json).toHaveBeenCalledWith({
            message: "Full name updated successfully",
            user: updatedUser,
        })
    })

    it("throws NotFoundError when the full name target user is missing", async () => {
        findOne.mockResolvedValue(null)
        findOneAndUpdate.mockResolvedValue(null)

        const { next } = await invoke(findHandler("/users/fullname", "put"), {
            body: { userId: "missing", firstName: "Ada", lastName: "Lovelace" },
        })

        expectHttpError(next, "NotFoundError", "User not found")
    })

    it("requires a user id and referral code", async () => {
        const { next } = await invoke(findHandler("/users/apply-referral", "post"), { body: {} })

        expectHttpError(next, "BadRequestError", "User ID and referral code are required")
    })

    it("throws when the applying user does not exist", async () => {
        findOne.mockResolvedValueOnce(null)

        const { next } = await invoke(findHandler("/users/apply-referral", "post"), {
            body: { userId: "u1", referralCode: "CODE1" },
        })

        expectHttpError(next, "NotFoundError", "User not found")
    })

    it("rejects a referral code the user already used", async () => {
        findOne.mockResolvedValueOnce({ userId: "u1", referralsUsed: ["CODE1"] })

        const { next } = await invoke(findHandler("/users/apply-referral", "post"), {
            body: { userId: "u1", referralCode: "CODE1" },
        })

        expectHttpError(next, "BadRequestError", "You have already used this referral code.")
    })

    it("rejects an invalid referral code", async () => {
        findOne
            .mockResolvedValueOnce({ userId: "u1", referralsUsed: [] })
            .mockResolvedValueOnce(null)

        const { next } = await invoke(findHandler("/users/apply-referral", "post"), {
            body: { userId: "u1", referralCode: "MISSING" },
        })

        expectHttpError(next, "BadRequestError", "Invalid referral code.")
    })

    it("rejects self-referral", async () => {
        findOne
            .mockResolvedValueOnce({ userId: "u1", referralsUsed: [] })
            .mockResolvedValueOnce({ userId: "u1", referralCode: "CODE1" })

        const { next } = await invoke(findHandler("/users/apply-referral", "post"), {
            body: { userId: "u1", referralCode: "CODE1" },
        })

        expectHttpError(next, "BadRequestError", "You cannot use your own referral code.")
    })

    it("grants referral bonus credits to both users and does not set a pro plan", async () => {
        findOne
            .mockResolvedValueOnce({ userId: "u1", referralsUsed: [] })
            .mockResolvedValueOnce({ userId: "u2", referralCode: "CODE1" })
        const updatedUser = { userId: "u1", credits: 100 }
        findOneAndUpdate.mockResolvedValue(updatedUser)

        const { res } = await invoke(findHandler("/users/apply-referral", "post"), {
            body: {
                userId: "u1",
                userEmail: "ada@example.com",
                userName: "ada",
                referralCode: "CODE1",
            },
        })

        expect(findOneAndUpdate).toHaveBeenNthCalledWith(
            1,
            { userId: "u1" },
            { $inc: { credits: REFERRAL_BONUS }, $push: { referralsUsed: "CODE1" } },
            { new: true },
        )
        expect(findOneAndUpdate).toHaveBeenNthCalledWith(
            2,
            { referralCode: "CODE1" },
            {
                $inc: { credits: REFERRAL_BONUS },
                $push: {
                    referrals: {
                        userId: "u1",
                        userEmail: "ada@example.com",
                        userName: "ada",
                    },
                },
            },
            { new: true },
        )
        expect(JSON.stringify(findOneAndUpdate.mock.calls[1][1])).not.toContain("isPro")
        expect(JSON.stringify(findOneAndUpdate.mock.calls[1][1])).not.toContain('"plan"')
        expect(res.json).toHaveBeenCalledWith({
            message: "Referral code applied successfully",
            credits: 100,
            user: updatedUser,
        })
    })

    it("requires every contact form field", async () => {
        const { next } = await invoke(findHandler("/users/contact", "post"), {
            body: { name: "Ada", email: "ada@example.com" },
        })

        expectHttpError(next, "BadRequestError", "All fields are required.")
    })

    it("sends the contact email through gmail", async () => {
        sendMail.mockResolvedValue({ accepted: ["support@visual-ai.app"] })

        const { res } = await invoke(findHandler("/users/contact", "post"), {
            body: {
                name: "Ada",
                email: "ada@example.com",
                subject: "Help",
                message: "Please help",
            },
        })

        expect(createTransport).toHaveBeenCalledWith({
            service: "gmail",
            auth: { user: "support@visual-ai.app", pass: "mail-pass" },
        })
        expect(sendMail).toHaveBeenCalledWith({
            from: "ada@example.com",
            to: "support@visual-ai.app",
            subject: "Help",
            text: "Please help",
        })
        expect(res.send).toHaveBeenCalledWith({ success: "Form submitted successfully!" })
    })
})

// T1.11 Verify runs this file but not multer.test.ts; import executes multer coverage.
import "../middlewares/multer.test.js"
