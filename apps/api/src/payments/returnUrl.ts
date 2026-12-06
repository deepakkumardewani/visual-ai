/** Where the buyer lands when the requested return path is missing or unsafe. */
export const DEFAULT_RETURN_PATH = "/create"

/** Longest app path we accept; real routes are far shorter. */
const MAX_RETURN_PATH_LENGTH = 256

/**
 * Plain app paths only: one leading slash, then URL-safe path characters. Excludes `\`, `%`,
 * `:`, `?`, `#`, whitespace and control characters, which is what open-redirect tricks rely on.
 */
const SAFE_RETURN_PATH = /^\/[A-Za-z0-9\-._~/]*$/

function isSafeReturnPath(candidate: unknown): candidate is string {
    return (
        typeof candidate === "string" &&
        candidate.length <= MAX_RETURN_PATH_LENGTH &&
        SAFE_RETURN_PATH.test(candidate) &&
        !candidate.startsWith("//")
    )
}

/**
 * Builds the checkout return URL on the web origin from a client-sent path. Open-redirect safe:
 * anything that is not a plain same-origin path falls back to `DEFAULT_RETURN_PATH`.
 * `webBaseUrl` is any absolute URL on the web app; only its origin is used.
 */
export function buildCheckoutReturnUrl(webBaseUrl: string, requestedPath: unknown): string {
    const origin = new URL(webBaseUrl).origin
    const path = isSafeReturnPath(requestedPath) ? requestedPath : DEFAULT_RETURN_PATH
    const url = new URL(path, origin)
    // Belt and braces: the regex already rules out host changes, the URL parser has the last word.
    if (url.origin !== origin) {
        return new URL(DEFAULT_RETURN_PATH, origin).toString()
    }
    return url.toString()
}
