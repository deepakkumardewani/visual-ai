/**
 * Application-specific error with HTTP status code
 */
export class HttpError extends Error {
    constructor(
        public statusCode: number,
        message: string,
    ) {
        super(message)
        this.name = "HttpError"
        // new.target keeps subclass prototypes intact, so `instanceof NotFoundError` works.
        Object.setPrototypeOf(this, new.target.prototype)
    }
}

/**
 * 400 Bad Request error
 */
export class BadRequestError extends HttpError {
    constructor(message: string) {
        super(400, message)
        this.name = "BadRequestError"
    }
}

/**
 * 401 Unauthorized error
 */
export class UnauthorizedError extends HttpError {
    constructor(message: string = "Unauthorized") {
        super(401, message)
        this.name = "UnauthorizedError"
    }
}

/**
 * 403 Forbidden error
 */
export class ForbiddenError extends HttpError {
    constructor(message: string = "Forbidden") {
        super(403, message)
        this.name = "ForbiddenError"
    }
}

export const PREMIUM_MODEL_REQUIRES_PRO = "PREMIUM_MODEL_REQUIRES_PRO"

/**
 * 403 raised when a non-Pro user requests a premium model; `code` lets clients show an upgrade prompt.
 */
export class PremiumModelRequiresProError extends ForbiddenError {
    readonly code = PREMIUM_MODEL_REQUIRES_PRO

    constructor(message: string = "This model requires a Pro plan") {
        super(message)
        this.name = "PremiumModelRequiresProError"
    }
}

/**
 * 404 Not Found error
 */
export class NotFoundError extends HttpError {
    constructor(message: string = "Not found") {
        super(404, message)
        this.name = "NotFoundError"
    }
}

/**
 * Check if an error is an HttpError
 */
export function isHttpError(error: unknown): error is HttpError {
    return error instanceof HttpError
}

/** Message Clerk's requireAuth passes to next() when there is no valid session. */
const CLERK_UNAUTHENTICATED_MESSAGE = "Unauthenticated"

const MIN_CLIENT_ERROR_STATUS = 400
const MAX_CLIENT_ERROR_STATUS = 499

/** body-parser/raw-body errors carry a 4xx `status` plus a string `type` (e.g. entity.too.large). */
function isBodyParserClientError(error: unknown): error is { status: number; type: string } {
    if (typeof error !== "object" || error === null) return false
    const { status, type } = error as { status?: unknown; type?: unknown }
    return (
        typeof type === "string" &&
        typeof status === "number" &&
        status >= MIN_CLIENT_ERROR_STATUS &&
        status <= MAX_CLIENT_ERROR_STATUS
    )
}

/**
 * HTTP status for any error reaching the catch-all handler. Clerk's requireAuth
 * forwards a plain Error (not an HttpError), which must surface as 401, not 500.
 */
export function resolveErrorStatus(error: unknown): number {
    if (isHttpError(error)) return error.statusCode
    if (isBodyParserClientError(error)) return error.status
    if (error instanceof Error && error.message === CLERK_UNAUTHENTICATED_MESSAGE) return 401
    return 500
}
