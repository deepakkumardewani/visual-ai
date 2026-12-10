import { env } from "./env.js"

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
export const allowedOrigins = [...LOCAL_ORIGINS, ...env.ALLOWED_ORIGINS]
