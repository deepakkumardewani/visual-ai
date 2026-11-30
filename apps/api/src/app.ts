import { v2 as cloudinary } from "cloudinary"
import cookieParser from "cookie-parser"
import cors from "cors"
import "dotenv/config"
import express, { Application, NextFunction, Request, Response } from "express"
import pinoHttp from "pino-http"
import { v4 as uuidv4 } from "uuid"

import { connectDB } from "./config/mongo.js"
import { env } from "./config/env.js"
import { resolveErrorStatus } from "./lib/errors.js"
import { logger } from "./lib/logger.js"
import { healthCheckRoute } from "./routes/healthcheck.js"
import { router } from "./routes/index.js"
import { seedFlags } from "./services/flag-service.js"
import { periodicHealthCheckService } from "./services/periodic-health-check-service.js"
import "./utils/cronJobs.js"
import { paymentsWebhookRouter } from "./payments/webhookRouter.js"
import { webhookRouter } from "./webhook/index.js"

const app: Application = express()

const LOCAL_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:3005",
    "http://localhost:3006",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://127.0.0.1:4173",
    "http://127.0.0.1:4174",
    "https://visual-ai.localhost",
    "http://visual-ai.localhost",
]

// Deployed origins differ per environment (prod apex vs. staging subdomain),
// so they come from ALLOWED_ORIGINS in the environment's .env file.
const allowedOrigins = [...LOCAL_ORIGINS, ...env.ALLOWED_ORIGINS]

const corsOptions = {
    origin: function (origin: any, callback: any) {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, origin)
        } else {
            callback(new Error("Not allowed by CORS"))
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
    ],
    credentials: true,
}

// The public unsubscribe endpoint is opened from email clients and posted by plain
// HTML forms (Origin is absent or the API's own), so it must bypass the origin check.
const NON_PUBLIC_EMAIL_PATH = /^(?!\/email(\/|$))/

app.use(NON_PUBLIC_EMAIL_PATH, cors(corsOptions))
app.options(NON_PUBLIC_EMAIL_PATH, cors(corsOptions))

// HTTP access logs: one-liners. Skip generate (domain logs cover those) + health/SSE noise.
app.use(
    pinoHttp({
        logger,
        genReqId: () => uuidv4(),
        quietReqLogger: true,
        autoLogging: {
            ignore: (req) => {
                const url = req.url ?? ""
                return (
                    url.startsWith("/health") ||
                    url.startsWith("/progress") ||
                    url.startsWith("/generate")
                )
            },
        },
        customSuccessMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode}`,
        customErrorMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode}`,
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

// Catch-all error handler — must be registered last. Ensures thrown HttpErrors
// (and anything else) reach the client with the right status code and a clean
// log line, instead of Express's default handler dumping a raw stack trace.
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const statusCode = resolveErrorStatus(err)
    const message = err instanceof Error ? err.message : "Internal server error"
    logger.error({ err }, `${req.method} ${req.url} ${statusCode} ${message}`)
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
