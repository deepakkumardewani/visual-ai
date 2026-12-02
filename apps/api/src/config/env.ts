import { envSchema } from "./env-schema.js"

/**
 * Parse and validate environment variables at boot
 */
function validateEnv() {
    const result = envSchema.safeParse(process.env)

    if (!result.success) {
        const missingVars = result.error.issues.map((issue) => issue.path.join(".")).join(", ")
        const errors = result.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("\n")

        console.error("Environment validation failed. Missing or invalid variables:")
        console.error(errors)
        console.error(`\nMissing vars: ${missingVars}`)
        process.exit(1)
    }

    if (result.data.DEV_COUNTRY_OVERRIDE) {
        console.warn(
            `DEV_COUNTRY_OVERRIDE=${result.data.DEV_COUNTRY_OVERRIDE} is set: pricing country is forced in development/test (ignored in staging/production).`,
        )
    }

    // Logger imports env, so console.warn is used here. Boot must never fail on a typo.
    const rawCountryOverride = process.env.DEV_COUNTRY_OVERRIDE?.trim()
    if (rawCountryOverride && !result.data.DEV_COUNTRY_OVERRIDE) {
        console.warn(
            `DEV_COUNTRY_OVERRIDE="${rawCountryOverride}" is not a valid ISO 3166-1 alpha-2 country code and was ignored.`,
        )
    }

    return result.data
}

/**
 * Validated environment variables
 */
export const env = validateEnv()
