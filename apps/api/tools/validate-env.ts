/**
 * Validates a server env file against the API's real boot schema, plus deploy rules the
 * schema can't know (the container port, the matching Clerk/Dodo mode per environment).
 *
 * Usage: bun apps/api/tools/validate-env.ts <staging|prod> <path-to-env-file>
 * Exit 0 = safe to push, 1 = the API would crash or misbehave with this file.
 */
import { readFileSync } from "node:fs"
import { parse } from "dotenv"
import { envSchema } from "../src/config/env-schema"

type Target = "staging" | "prod"

/** Compose injects these per service, so they are allowed to be absent from the file. */
const COMPOSE_INJECTED: Record<string, string> = {
    ENABLE_CRON: "false",
    QUEUE_PREFIX: "validate",
    REDIS_PASSWORD: "validate",
}

/** The container always listens on 3001; compose maps the host port (3001 prod, 3002 staging). */
const CONTAINER_PORT = "3001"

/** Keys that belong in infra/.env (compose interpolation), not in a service env file. */
const COMPOSE_ONLY_KEYS = ["GHCR_IMAGE", "GHCR_TAG", "GHCR_STAGING_TAG"]

const LEGACY_KEYS = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]

interface TargetRules {
    nodeEnv: string
    clerkPrefix: string
    dodoMode: string
}

const RULES: Record<Target, TargetRules> = {
    staging: { nodeEnv: "staging", clerkPrefix: "sk_test_", dodoMode: "test_mode" },
    prod: { nodeEnv: "production", clerkPrefix: "sk_live_", dodoMode: "live_mode" },
}

function parseArgs(argv: string[]): { target: Target; file: string } {
    const [target, file] = argv
    if ((target !== "staging" && target !== "prod") || !file) {
        console.error("Usage: bun apps/api/tools/validate-env.ts <staging|prod> <env-file>")
        process.exit(2)
    }
    return { target, file }
}

function deployRuleErrors(vars: Record<string, string>, rules: TargetRules): string[] {
    const errors: string[] = []
    if (vars.NODE_ENV !== rules.nodeEnv) errors.push(`NODE_ENV must be "${rules.nodeEnv}"`)
    if (vars.APP_PORT !== CONTAINER_PORT) {
        errors.push(
            `APP_PORT must be ${CONTAINER_PORT} (container port; compose maps the host port)`,
        )
    }
    if (!vars.CLERK_SECRET_KEY?.startsWith(rules.clerkPrefix)) {
        errors.push(`CLERK_SECRET_KEY must be a ${rules.clerkPrefix}* key for this environment`)
    }
    if ((vars.DODO_PAYMENTS_ENVIRONMENT ?? "test_mode") !== rules.dodoMode) {
        errors.push(`DODO_PAYMENTS_ENVIRONMENT must be "${rules.dodoMode}"`)
    }
    if (!vars.ALLOWED_ORIGINS)
        errors.push("ALLOWED_ORIGINS is empty, so the browser app will fail CORS")
    return errors
}

function warnings(vars: Record<string, string>): string[] {
    const present = (keys: string[]) => keys.filter((key) => key in vars)
    const warns: string[] = []
    const legacy = present(LEGACY_KEYS)
    if (legacy.length) warns.push(`legacy keys can be removed: ${legacy.join(", ")}`)
    const composeOnly = present(COMPOSE_ONLY_KEYS)
    if (composeOnly.length)
        warns.push(`compose-only keys belong in infra/.env: ${composeOnly.join(", ")}`)
    if (!vars.ADMIN_USER_IDS)
        warns.push("ADMIN_USER_IDS is empty, so nobody can open /admin (feature flags)")
    return warns
}

function main(): void {
    const { target, file } = parseArgs(process.argv.slice(2))
    const vars = parse(readFileSync(file))
    const result = envSchema.safeParse({ ...COMPOSE_INJECTED, ...vars })

    const errors = result.success
        ? []
        : result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    errors.push(...deployRuleErrors(vars, RULES[target]))

    for (const warn of warnings(vars)) console.warn(`  warn  ${warn}`)
    if (errors.length) {
        for (const error of errors) console.error(`  FAIL  ${error}`)
        console.error(`\n${file} is NOT valid for ${target} (${errors.length} problem(s)).`)
        process.exit(1)
    }
    console.log(`${file} is valid for ${target}.`)
}

main()
