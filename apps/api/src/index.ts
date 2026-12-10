import { app } from "./app.js"
import { env } from "./config/env.js"
import { redisClient } from "./config/redis.js"
import { closeLogTransports, logger, remoteLoggingStatusMessage } from "./lib/logger.js"
import { startGenerationWorker } from "./queue/generation-worker.js"

const generationWorker = startGenerationWorker()

/* Graceful shutdown — close worker (wait for active jobs), then Redis */
async function shutdown(signal: string) {
    logger.info(`${signal} signal received`)
    let exitCode = 0
    try {
        await generationWorker.close()
        await redisClient.quit()
    } catch (err) {
        logger.error({ err }, "Graceful shutdown failed")
        exitCode = 1
    } finally {
        // Last, so the shutdown lines above still reach Axiom; runs even if a close above throws.
        await closeLogTransports()
    }
    process.exit(exitCode)
}

process.on("SIGTERM", () => void shutdown("SIGTERM"))
process.on("SIGINT", () => void shutdown("SIGINT"))

const listenPort = process.env.PORT ? Number(process.env.PORT) : env.APP_PORT

app.listen(listenPort, () => {
    const publicUrl = process.env.PORTLESS_URL ?? `${env.APP_SERVER}:${env.APP_PORT}`
    logger.info(remoteLoggingStatusMessage)
    logger.info(`API listening on port ${listenPort} (${publicUrl})`)
})
