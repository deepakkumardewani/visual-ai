import axiomTransport from "@axiomhq/pino"

interface AxiomTargetOptions {
    token: string
    dataset: string
    edgeUrl: string
}

/** An identical ingest error is reported at most once per window, so an outage can't spam stderr. */
export const INGEST_ERROR_REPORT_WINDOW_MS = 60_000
/** Bounds memory when error messages carry varying text (ids, timestamps). */
const MAX_TRACKED_MESSAGES = 50

/**
 * pino worker target wrapping @axiomhq/pino. It exists because the Axiom client's default
 * onError prints on EVERY failed flush (an outage would spam stderr) and a function option
 * can't cross the worker boundary. Here each distinct message is reported once per window.
 * Never log the token: only the dataset and the error message are reported.
 */
export default async function axiomTarget(options: AxiomTargetOptions) {
    const lastReportedAt = new Map<string, number>()

    const shouldReport = (message: string, now: number): boolean => {
        const last = lastReportedAt.get(message)
        if (last !== undefined && now - last < INGEST_ERROR_REPORT_WINDOW_MS) return false
        // Re-insert so Map order stays oldest-first; evict the oldest when full.
        lastReportedAt.delete(message)
        lastReportedAt.set(message, now)
        if (lastReportedAt.size > MAX_TRACKED_MESSAGES) {
            lastReportedAt.delete(lastReportedAt.keys().next().value as string)
        }
        return true
    }

    const reportIngestError = (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        if (!shouldReport(message, Date.now())) return
        console.error(
            `[axiom-transport] ingest to dataset "${options.dataset}" failed (repeats suppressed for ${INGEST_ERROR_REPORT_WINDOW_MS / 1000}s): ${message}`,
        )
    }

    return axiomTransport({ ...options, onError: reportIngestError })
}
