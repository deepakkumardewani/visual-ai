import { v2 as cloudinary } from "cloudinary"
import cookieParser from "cookie-parser"
import cors from "cors"
import "dotenv/config"
import express, { Application, NextFunction, Request, Response } from "express"
import pinoHttp from "pino-http"
import { v4 as uuidv4, validate as isUuid } from "uuid"

import { connectDB } from "./config/mongo.js"
import { allowedOrigins } from "./config/allowed-origins.js"
import { env } from "./config/env.js"
import { ForbiddenError, resolveErrorStatus } from "./lib/errors.js"
import { logger } from "./lib/logger.js"
import { healthCheckRoute } from "./routes/healthcheck.js"
import { router } from "./routes/index.js"
import { logsRouter } from "./routes/logs.js"
import { seedFlags } from "./services/flag-service.js"
import { periodicHealthCheckService } from "./services/periodic-health-check-service.js"
import "./utils/cronJobs.js"
import { paymentsWebhookRouter } from "./payments/webhookRouter.js"
import { webhookRouter } from "./webhook/index.js"

const app: Application = express()

const REQUEST_ID_HEADER = "X-Request-Id"
// Exactly one reverse-proxy hop (nginx) sits in front of the API. Never `true`: that would
// trust a client-forged X-Forwarded-For and defeat per-IP rate limits.
const TRUSTED_PROXY_HOPS = 1
const UUID_STRING_LENGTH = 36

app.set("trust proxy", TRUSTED_PROXY_HOPS)

/** Reuses a client-sent id only when it is a well-formed UUID; anything else is replaced. */
function resolveRequestId(incoming: string | string[] | undefined): string {
    if (
        typeof incoming === "string" &&
        incoming.length === UUID_STRING_LENGTH &&
        isUuid(incoming)
    ) {
        return incoming
    }
    return uuidv4()
}

const corsOptions = {
    origin: function (origin: any, callback: any) {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, origin)
        } else {
            callback(new ForbiddenError("Not allowed by CORS"))
        }
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
        "Accept",
        "Content-Type",
        "Authorization",
        "Mode",
        "X-Requested-With",
        "X-Automated-Browser",
        REQUEST_ID_HEADER,
    ],
    // Lets the browser read the id so web error logs can be correlated with API logs.
    exposedHeaders: [REQUEST_ID_HEADER],
    credentials: true,
}

// The public unsubscribe endpoint is opened from email clients and posted by plain
// HTML forms (Origin is absent or the API's own), so it must bypass the origin check.
const NON_PUBLIC_EMAIL_PATH = /^(?!\/email(\/|$))/

// Registered before CORS so CORS rejections and preflights still get X-Request-Id and req.log.
// HTTP access logs: one-liners. Skip generate (domain logs cover those) + health/SSE noise.
app.use(
    pinoHttp({
        logger,
        genReqId: (req, res) => {
            const id = resolveRequestId(req.headers[REQUEST_ID_HEADER.toLowerCase()])
            res.setHeader(REQUEST_ID_HEADER, id)
            return id
        },
        quietReqLogger: true,
        autoLogging: {
            ignore: (req) => {
                const url = req.url ?? ""
                return (
                    url.startsWith("/health") ||
                    url.startsWith("/progress") ||
                    url.startsWith("/generate") ||
                    // browser log beacons would flood the API dataset
                    url.startsWith("/logs")
                )
            },
        },
        customSuccessMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode}`,
        customErrorMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode}`,
        // Numeric field so APL can filter `statusCode >= 500` (the res serializer is disabled).
        customSuccessObject: (_req, res, val) => ({ ...val, statusCode: res.statusCode }),
        customErrorObject: (_req, res, _err, val) => ({ ...val, statusCode: res.statusCode }),
        customProps: (req) => {
            const origin = req.headers.origin
            return origin ? { origin } : {}
        },
        serializers: {
            req: () => undefined,
            res: () => undefined,
        },
    }),
)

app.use(NON_PUBLIC_EMAIL_PATH, cors(corsOptions))
app.options(NON_PUBLIC_EMAIL_PATH, cors(corsOptions))

// Before the global body parsers: /logs parses its own text/plain (sendBeacon) bodies with a
// small limit, and express.text marks the body parsed so express.json later skips it.
app.use("/logs", logsRouter)

// Webhook routes must come before body-parsing middleware to preserve raw body
app.use("/", webhookRouter)
app.use("/", paymentsWebhookRouter)
app.use("/", healthCheckRoute)

// Connect to the database
connectDB()

// Mongoose buffers until the connection is up; seeding never flips an existing flag.
void seedFlags()

// Start periodic health check
periodicHealthCheckService.startPeriodicHealthCheck()

// Body parsing middlewares
app.use(express.json())
app.use(express.urlencoded({ extended: true }))
app.use(cookieParser() as any)

// Application routes
router.use(express.json())
app.use("/", router)

// Unmatched routes. Error-flow requests skip this and reach the error handler below.
app.use((_req: Request, res: Response) => {
    res.status(404).json({ message: "404 - Not Found" })
})

const SERVER_ERROR_MIN_STATUS = 500

// Catch-all error handler — must be registered last. Ensures thrown HttpErrors
// (and anything else) reach the client with the right status code and a clean
// log line, instead of Express's default handler dumping a raw stack trace.
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const statusCode = resolveErrorStatus(err)
    const message = err instanceof Error ? err.message : "Internal server error"
    // req.log is absent only if the error predates pino-http; fall back so the handler can't throw.
    const log = req.log ?? logger
    // Client errors (bots, bad origins, bad input) are expected noise; keep `error` for server faults.
    const level = statusCode >= SERVER_ERROR_MIN_STATUS ? "error" : "warn"
    log[level]({ err, statusCode }, `${req.method} ${req.url} ${statusCode} ${message}`)
    res.status(statusCode).json({ error: message })
})

// Cloudinary configuration
cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
})

export { app }
