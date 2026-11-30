import {
    FEATURE_FLAGS,
    FEATURE_FLAG_KEYS,
    isFeatureFlagKey,
    type AdminFlagDto,
    type FeatureFlagKey,
    type FlagStates,
} from "@visual-ai/shared"

import { redisClient } from "../config/redis.js"
import { isE2eUser } from "../lib/e2e-user.js"
import { NotFoundError } from "../lib/errors.js"
import { createLogger } from "../lib/logger.js"
import { FlagModel, type IFlag } from "../models/flag.js"

const logger = createLogger("flag-service")

export const FLAGS_CACHE_KEY = "feature-flags:v1"
/** Bounds how long a toggle can lag if the cache bust itself fails. */
export const FLAGS_CACHE_TTL_SECONDS = 30
/** Bumped on every invalidation; a cache fill only lands if it is unchanged. No TTL by design. */
export const FLAGS_CACHE_VERSION_KEY = "feature-flags:version"
const NO_CACHE_VERSION = ""

/** KEYS: version, cache. ARGV: expected version, states JSON, TTL. A missing key GETs as false. */
const WRITE_IF_VERSION_SCRIPT = `
if (redis.call('GET', KEYS[1]) or '') == ARGV[1] then
    redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
    return 1
end
return 0
`

function buildStates(value: (key: FeatureFlagKey) => boolean): FlagStates {
    return Object.fromEntries(FEATURE_FLAG_KEYS.map((key) => [key, value(key)])) as FlagStates
}

const allOff = () => buildStates(() => false)
const allOn = () => buildStates(() => true)

function parseCached(raw: string | null): FlagStates | null {
    if (!raw) return null
    try {
        const parsed = JSON.parse(raw) as Partial<FlagStates>
        return buildStates((key) => parsed[key] === true)
    } catch (err) {
        logger.error({ err }, "Discarding unparseable flag cache entry")
        return null
    }
}

async function readCache(): Promise<FlagStates | null> {
    try {
        return parseCached(await redisClient.get(FLAGS_CACHE_KEY))
    } catch (err) {
        logger.error({ err }, "Flag cache read failed, falling back to the database")
        return null
    }
}

/** Snapshot of the invalidation counter; null when it cannot be read (the fill is then skipped). */
async function readCacheVersion(): Promise<string | null> {
    try {
        return (await redisClient.get(FLAGS_CACHE_VERSION_KEY)) ?? NO_CACHE_VERSION
    } catch (err) {
        logger.error({ err }, "Flag cache version read failed; skipping the cache fill")
        return null
    }
}

/**
 * Caches the states only if no invalidation happened since `version` was read (before the DB
 * read), so a read that raced a toggle can never re-cache the pre-toggle state.
 */
async function writeCacheIfUnchanged(states: FlagStates, version: string | null): Promise<void> {
    if (version === null) return
    try {
        await redisClient.eval(
            WRITE_IF_VERSION_SCRIPT,
            2,
            FLAGS_CACHE_VERSION_KEY,
            FLAGS_CACHE_KEY,
            version,
            JSON.stringify(states),
            FLAGS_CACHE_TTL_SECONDS,
        )
    } catch (err) {
        logger.error({ err }, "Flag cache write failed")
    }
}

/** Must run after the DB write: bumping first would let a racing read fill with the old state. */
async function invalidateCache(): Promise<void> {
    try {
        const results = await redisClient
            .multi()
            .incr(FLAGS_CACHE_VERSION_KEY)
            .del(FLAGS_CACHE_KEY)
            .exec()
        // exec() reports per-command failures in its results rather than rejecting.
        const failure = results?.find(([err]) => err)?.[0]
        if (!results || failure) throw failure ?? new Error("Flag cache bust was aborted")
    } catch (err) {
        logger.error({ err }, "Flag cache bust failed; the TTL will expire the stale entry")
    }
}

/** Missing DB rows read as the registry default (OFF). */
async function readStatesFromDb(): Promise<FlagStates> {
    const rows = await FlagModel.find({ key: { $in: FEATURE_FLAG_KEYS } }).lean()
    const enabledByKey = new Map(rows.map((row) => [row.key, row.enabled === true]))
    return buildStates((key) => enabledByKey.get(key) ?? false)
}

/** Global flag state. Fails closed: any DB error yields every flag OFF (and is not cached). */
export async function getFlagStates(): Promise<FlagStates> {
    const cached = await readCache()
    if (cached) return cached
    const version = await readCacheVersion()
    try {
        const states = await readStatesFromDb()
        await writeCacheIfUnchanged(states, version)
        return states
    } catch (err) {
        logger.error({ err }, "Flag lookup failed, treating every flag as OFF")
        return allOff()
    }
}

/** The e2e user sees everything ON so media suites keep passing; never trust a client id here. */
export async function resolveFlagsForUser(userId: string | undefined): Promise<FlagStates> {
    if (isE2eUser(userId)) return allOn()
    return getFlagStates()
}

export async function isFlagEnabled(
    key: FeatureFlagKey,
    userId: string | undefined,
): Promise<boolean> {
    return (await resolveFlagsForUser(userId))[key]
}

/** Inserts registry flags missing from the DB as OFF; existing rows are never modified. */
export async function seedFlags(): Promise<void> {
    try {
        const now = new Date()
        await FlagModel.bulkWrite(
            FEATURE_FLAGS.map((flag) => ({
                updateOne: {
                    filter: { key: flag.key },
                    update: {
                        $setOnInsert: {
                            key: flag.key,
                            enabled: flag.default,
                            updatedAt: now,
                            updatedBy: null,
                        },
                    },
                    upsert: true,
                },
            })),
        )
        await invalidateCache()
        logger.info({ count: FEATURE_FLAGS.length }, "Feature flags seeded")
    } catch (err) {
        logger.error({ err }, "Feature flag seeding failed; missing flags read as OFF")
    }
}

type RegistryFields = Pick<AdminFlagDto, "label" | "description" | "group" | "path" | "stale">

function registryFields(key: string): RegistryFields {
    const definition = FEATURE_FLAGS.find((flag) => flag.key === key)
    if (!definition) return { label: key, description: "", group: null, path: null, stale: true }
    const { label, description, group, path } = definition
    return { label, description, group, path, stale: false }
}

function toDto(row: IFlag): AdminFlagDto {
    return {
        key: row.key,
        ...registryFields(row.key),
        enabled: row.enabled === true,
        updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
        updatedBy: row.updatedBy ?? null,
    }
}

/** Registry flags first (registry order), then stale DB-only flags by key. */
export async function listAdminFlags(): Promise<AdminFlagDto[]> {
    const rows = await FlagModel.find().lean()
    const byKey = new Map(rows.map((row) => [row.key, row as IFlag]))
    const registered = FEATURE_FLAGS.map((flag) => {
        const row = byKey.get(flag.key)
        if (row) return toDto(row)
        return {
            key: flag.key,
            ...registryFields(flag.key),
            enabled: flag.default,
            updatedAt: null,
            updatedBy: null,
        }
    })
    const stale = rows
        .filter((row) => !isFeatureFlagKey(row.key))
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((row) => toDto(row as IFlag))
    return [...registered, ...stale]
}

export async function setFlagEnabled(
    key: string,
    enabled: boolean,
    updatedBy: string,
): Promise<AdminFlagDto> {
    if (!isFeatureFlagKey(key)) throw new NotFoundError("Flag not found")
    const row = await FlagModel.findOneAndUpdate(
        { key },
        { $set: { enabled, updatedAt: new Date(), updatedBy } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean()
    await invalidateCache()
    logger.info({ key, enabled, updatedBy }, "Feature flag toggled")
    return toDto(row as IFlag)
}
