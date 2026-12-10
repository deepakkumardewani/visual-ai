import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const TOKEN = "xaat-super-secret-token"
const DATASET = "api-dataset"
const EDGE_URL = "https://eu-central-1.aws.edge.axiom.co"

const axiomTransportMock = vi.hoisted(() => vi.fn())
vi.mock("@axiomhq/pino", () => ({ default: axiomTransportMock }))

import axiomTarget, { INGEST_ERROR_REPORT_WINDOW_MS } from "./axiom-transport-target.js"

type OnError = (error: unknown) => void

async function createTarget() {
    await axiomTarget({
        token: TOKEN,
        dataset: DATASET,
        edgeUrl: EDGE_URL,
    })
    return axiomTransportMock.mock.calls[0][0] as { onError: OnError } & Record<string, unknown>
}

describe("axiom-transport-target", () => {
    let consoleError: ReturnType<typeof vi.spyOn>

    afterEach(() => {
        vi.useRealTimers()
    })

    beforeEach(() => {
        vi.useFakeTimers()
        axiomTransportMock.mockReset()
        axiomTransportMock.mockReturnValue({ stream: true })
        consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
        consoleError.mockClear()
    })

    it("returns the Axiom transport and forwards token, dataset and edge url", async () => {
        const result = await axiomTarget({ token: TOKEN, dataset: DATASET, edgeUrl: EDGE_URL })

        expect(result).toEqual({ stream: true })
        expect(axiomTransportMock).toHaveBeenCalledWith(
            expect.objectContaining({
                token: TOKEN,
                dataset: DATASET,
                edgeUrl: EDGE_URL,
                onError: expect.any(Function),
            }),
        )
    })

    it("reports an ingest error with dataset context", async () => {
        const { onError } = await createTarget()

        onError(new Error("401 unauthorized"))

        expect(consoleError).toHaveBeenCalledTimes(1)
        const message = String(consoleError.mock.calls[0][0])
        expect(message).toContain(DATASET)
        expect(message).toContain("401 unauthorized")
    })

    it("never prints the token", async () => {
        const { onError } = await createTarget()

        onError(new Error("boom"))

        expect(JSON.stringify(consoleError.mock.calls)).not.toContain(TOKEN)
    })

    it("reports each distinct message once per window, however often it repeats", async () => {
        const { onError } = await createTarget()

        onError(new Error("network down"))
        onError(new Error("network down"))
        onError(new Error("network down"))
        onError(new Error("503 unavailable"))
        onError(new Error("503 unavailable"))

        expect(consoleError).toHaveBeenCalledTimes(2)
        expect(String(consoleError.mock.calls[1][0])).toContain("503 unavailable")
    })

    it("reports the same message again after the window elapses", async () => {
        const { onError } = await createTarget()

        onError(new Error("network down"))
        vi.advanceTimersByTime(INGEST_ERROR_REPORT_WINDOW_MS - 1)
        onError(new Error("network down"))
        expect(consoleError).toHaveBeenCalledTimes(1)

        vi.advanceTimersByTime(1)
        onError(new Error("network down"))
        expect(consoleError).toHaveBeenCalledTimes(2)
    })

    it("stays bounded when every message differs", async () => {
        const { onError } = await createTarget()

        for (let i = 0; i < 200; i++) onError(new Error(`unique ${i}`))
        // The oldest messages were evicted, so they may report again; nothing throws or leaks.
        onError(new Error("unique 0"))

        expect(consoleError).toHaveBeenCalledTimes(201)
    })

    it("handles non-Error values without throwing", async () => {
        const { onError } = await createTarget()

        expect(() => onError("string failure")).not.toThrow()
        expect(() => onError(undefined)).not.toThrow()

        expect(String(consoleError.mock.calls[0][0])).toContain("string failure")
    })
})
