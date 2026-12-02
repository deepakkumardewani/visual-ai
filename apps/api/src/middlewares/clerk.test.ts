import { beforeEach, describe, expect, it, vi } from "vitest"

const {
    verifyToken,
    createClerkClient,
    createClerkExpressRequireAuth,
    createClerkExpressWithAuth,
    mockLogger,
} = vi.hoisted(() => {
    const verifyToken = vi.fn()
    return {
        verifyToken,
        createClerkClient: vi.fn(() => ({ verifyToken })),
        createClerkExpressRequireAuth: vi.fn(() => vi.fn(() => "require-auth-middleware")),
        createClerkExpressWithAuth: vi.fn(() => vi.fn(() => "with-auth-middleware")),
        mockLogger: { error: vi.fn(), info: vi.fn() },
    }
})

vi.mock("@clerk/clerk-sdk-node", () => ({
    createClerkClient: (...args: any[]) => Reflect.apply(createClerkClient, undefined, args),
    createClerkExpressRequireAuth: (...args: any[]) =>
        Reflect.apply(createClerkExpressRequireAuth, undefined, args),
    createClerkExpressWithAuth: (...args: any[]) =>
        Reflect.apply(createClerkExpressWithAuth, undefined, args),
}))

vi.mock("../config/env.js", () => ({
    env: {
        CLERK_SECRET_KEY: "clerk-secret",
        CLERK_PUBLISHABLE_KEY: "clerk-pub",
        CLERK_JWT_KEY: "clerk-jwt",
        E2E_USER_IDS: ["e2e_user"],
        ALLOWED_ORIGINS: ["https://staging.visual-ai.app", "https://visual-ai.app"],
    },
}))

vi.mock("../lib/logger.js", () => ({
    createLogger: () => mockLogger,
}))

import {
    ClerkExpressRequireAuth,
    authenticateProgress,
    blockAutomatedRealUser,
    clerkClient,
    requireAuth,
} from "./clerk.js"

describe("clerk middleware", () => {
    beforeEach(() => {
        verifyToken.mockReset()
        mockLogger.error.mockClear()
    })

    it("exports a clerk client and require-auth middleware", () => {
        expect(clerkClient).toEqual({ verifyToken })
        expect(typeof ClerkExpressRequireAuth).toBe("function")
        expect(requireAuth).toBeTypeOf("function")
        expect(createClerkExpressRequireAuth).toHaveBeenCalledWith({
            clerkClient: { verifyToken },
        })
        expect(ClerkExpressRequireAuth).toHaveBeenCalledWith({
            authorizedParties: [
                "http://localhost:3000",
                "http://localhost:3005",
                "http://127.0.0.1:4173",
                "http://127.0.0.1:4174",
                "https://visual-ai.localhost",
                "http://visual-ai.localhost",
                "https://visual-ai.app",
                "https://staging.visual-ai.app",
            ],
        })
    })

    it("calls next when the progress token verifies", async () => {
        verifyToken.mockResolvedValue({ sub: "user-1" })
        const req = { query: { token: "valid-token" } } as any
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as any
        const next = vi.fn()

        await authenticateProgress(req, res, next)

        expect(verifyToken).toHaveBeenCalledWith("valid-token", {
            jwtKey: "clerk-jwt",
            authorizedParties: [
                "http://localhost:3000",
                "http://localhost:3005",
                "http://127.0.0.1:4173",
                "http://127.0.0.1:4174",
                "https://visual-ai.localhost",
                "http://visual-ai.localhost",
                "https://visual-ai.app",
                "https://staging.visual-ai.app",
            ],
        })
        expect(next).toHaveBeenCalledTimes(1)
        expect(res.status).not.toHaveBeenCalled()
    })

    it("returns 401 when token verification fails", async () => {
        const error = new Error("invalid token")
        verifyToken.mockRejectedValue(error)
        const req = { query: { token: "bad-token" } } as any
        const res = { status: vi.fn().mockReturnThis(), json: vi.fn() } as any
        const next = vi.fn()

        await authenticateProgress(req, res, next)

        expect(mockLogger.error).toHaveBeenCalledWith({ err: error }, "Token verification failed")
        expect(res.status).toHaveBeenCalledWith(401)
        expect(res.json).toHaveBeenCalledWith({ message: "Unauthorized" })
        expect(next).not.toHaveBeenCalled()
    })
})

describe("blockAutomatedRealUser", () => {
    function run(headers: Record<string, string>, userId: string) {
        const next = vi.fn()
        const json = vi.fn()
        const res = { status: vi.fn(() => ({ json })) }
        blockAutomatedRealUser({ headers, auth: { userId } } as any, res as any, next)
        return { next, res, json }
    }

    it("blocks an automated browser on a non-e2e account", () => {
        const { next, res } = run({ "x-automated-browser": "1" }, "personal_user")
        expect(next).not.toHaveBeenCalled()
        expect(res.status).toHaveBeenCalledWith(403)
    })

    it("lets an automated browser act as the e2e user", () => {
        expect(run({ "x-automated-browser": "1" }, "e2e_user").next).toHaveBeenCalled()
    })

    it("ignores ordinary browsers", () => {
        expect(run({}, "personal_user").next).toHaveBeenCalled()
    })
})
