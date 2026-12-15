import mongoose from "mongoose"

import { FeatureType, HISTORY_CAP, PLAN } from "@visual-ai/shared"
import type {
    MediaAssetBulkDeleteResponse,
    MediaAssetDeleteResult,
    MediaAssetDto,
    MediaAssetListResponse,
    MediaAssetPatch,
    MediaAssetType,
    MediaListSort,
} from "@visual-ai/shared"

import { isE2eUser } from "../lib/e2e-user.js"
import { HttpError, NotFoundError } from "../lib/errors.js"
import { fakeMediaUpload } from "../lib/fake-cloudinary.js"
import { createLogger } from "../lib/logger.js"
import { MediaAssetModel } from "../models/media-asset.js"
import { UserModel as User } from "../models/user.js"
import { buildMediaFolder, uploadMediaToCloudinary } from "../utils/cloudinary.js"
import type { MediaUploadResult } from "../utils/cloudinary.js"
import { deleteMediaByPublicIds } from "./cloudinary-service.js"
import { resolveUserIsPro } from "./generation-service.js"

const logger = createLogger("media-asset-service")

export const HISTORY_FULL_CODE = "HISTORY_FULL"
export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 50
const TITLE_MAX_CHARS = 60
const CURSOR_SEPARATOR = "_"
const VIDEO_FEATURES: ReadonlySet<string> = new Set([
    FeatureType.VIDEO,
    FeatureType.WATERMARK_VIDEO,
    FeatureType.AUTOCAPTION,
])
const IMAGE_FEATURES: ReadonlySet<string> = new Set([FeatureType.WATERMARK_IMAGE])
const TRANSCRIPT_FOLDER_SUFFIX = "transcripts"

export interface PersistAssetArgs {
    userId: string
    jobId: string
    modelKey: string
    featureType: FeatureType
    prompt: string
    outputUrl: string
    /** Second output of a tool (the autocaption transcript); copied off the expiring provider URL. */
    transcriptUrl?: string
    creditsCharged: number
    /** Model input snapshot; the caller guarantees it holds no secrets. */
    params?: Record<string, unknown>
}

export interface ListAssetsOptions {
    type?: MediaAssetType
    /** Feature values hidden from the list (their studio flag is OFF). */
    excludeFeatures?: string[]
    /** Only this feature; empty when it is hidden by its studio flag. */
    feature?: string
    /** Case-insensitive literal match over title, prompt and lyrics. */
    q?: string
    sort?: MediaListSort
    favorite?: boolean
    cursor?: string
    limit?: number
}

type AssetDoc = InstanceType<typeof MediaAssetModel>

function mediaTypeOf(feature: string): MediaAssetType {
    if (VIDEO_FEATURES.has(feature)) return "video"
    return IMAGE_FEATURES.has(feature) ? "image" : "audio"
}

/** Cloudinary files audio and video under "video"; pictures stay "image". */
function resourceTypeOf(type: MediaAssetType): "image" | "video" {
    return type === "image" ? "image" : "video"
}

/** Maps a row to the client shape; the stored publicId and params stay server-side. */
export function toMediaAssetDto(doc: AssetDoc): MediaAssetDto {
    return {
        id: doc._id.toString(),
        type: doc.type,
        feature: doc.feature as FeatureType,
        modelKey: doc.modelKey,
        title: doc.title,
        url: doc.url,
        format: doc.format ?? undefined,
        bytes: doc.bytes ?? undefined,
        durationSec: doc.durationSec ?? undefined,
        width: doc.width ?? undefined,
        height: doc.height ?? undefined,
        posterUrl: doc.posterUrl ?? undefined,
        transcriptUrl: doc.transcriptUrl ?? undefined,
        prompt: doc.prompt || undefined,
        lyrics: doc.lyrics ?? undefined,
        parentId: doc.parentId?.toString(),
        creditsCharged: doc.creditsCharged,
        saved: doc.saved,
        favorite: doc.favorite ?? false,
        createdAt: doc.createdAt.toISOString(),
    }
}

const CLOUDINARY_UPLOAD_SEGMENT = "/upload/"
/** Cloudinary transformation that renders the first frame of a video. */
const POSTER_FRAME_TRANSFORM = "so_0"
const FILE_EXTENSION_PATTERN = /\.[a-z0-9]+$/i

/** Still image of a stored video's first frame; same asset id, jpg extension. */
export function videoPosterUrl(videoUrl: string): string {
    const still = videoUrl.replace(FILE_EXTENSION_PATTERN, "")
    const withFrame = still.replace(
        CLOUDINARY_UPLOAD_SEGMENT,
        `${CLOUDINARY_UPLOAD_SEGMENT}${POSTER_FRAME_TRANSFORM}/`,
    )
    return `${withFrame}.jpg`
}

function assertObjectId(id: string): void {
    if (!mongoose.isValidObjectId(id)) throw new NotFoundError("Asset not found")
}

/** Images (embedded in the user) and media assets share one history cap (G3). */
export async function countUserHistory(userId: string): Promise<number> {
    const [user, mediaCount] = await Promise.all([
        User.findOne({ userId }, { history: 1 }).lean(),
        MediaAssetModel.countDocuments({ userId }),
    ])
    return (user?.history?.length ?? 0) + mediaCount
}

async function isHistoryFull(userId: string): Promise<boolean> {
    const cap = HISTORY_CAP[(await resolveUserIsPro(userId)) ? PLAN.PRO : PLAN.FREE]
    return (await countUserHistory(userId)) >= cap
}

/**
 * Stores the job's asset, or returns it unsaved at the provider URL when the history is full.
 * The row keeps the provider URL until copyMediaAssetToCloudinary swaps in the permanent one.
 */
export async function persistMediaAsset(args: PersistAssetArgs): Promise<MediaAssetDto> {
    const {
        userId,
        jobId,
        modelKey,
        featureType,
        prompt,
        outputUrl,
        transcriptUrl,
        creditsCharged,
        params,
    } = args
    const base = {
        type: mediaTypeOf(featureType),
        feature: featureType,
        modelKey,
        title: prompt.slice(0, TITLE_MAX_CHARS),
        url: outputUrl,
        transcriptUrl,
        prompt,
        creditsCharged,
    }
    if (await isHistoryFull(userId)) {
        logger.info({ userId }, "Media asset not saved: history cap reached")
        return { ...base, id: jobId, saved: false }
    }
    const doc = await MediaAssetModel.create({ ...base, userId, jobId, params, saved: true })
    return toMediaAssetDto(doc)
}

/** The transcript is a text file, so it is filed as a Cloudinary "raw" resource. */
async function copyTranscript(
    sourceUrl: string,
    userId: string,
    folder: string,
): Promise<MediaUploadResult> {
    if (isE2eUser(userId)) return fakeMediaUpload("raw")
    return uploadMediaToCloudinary(sourceUrl, `${folder}/${TRANSCRIPT_FOLDER_SUFFIX}`, "raw")
}

/**
 * Copies a saved asset's provider output to Cloudinary and updates the row.
 * On failure the row is removed so the expiring provider URL never reaches the user's library.
 */
export async function copyMediaAssetToCloudinary(
    asset: MediaAssetDto,
    userId: string,
): Promise<MediaAssetDto> {
    if (!asset.saved) return asset
    try {
        // E2E users never reach real Cloudinary.
        const resourceType = resourceTypeOf(asset.type)
        const folder = buildMediaFolder(userId, asset.feature)
        const uploaded = isE2eUser(userId)
            ? fakeMediaUpload(asset.type)
            : await uploadMediaToCloudinary(asset.url, folder, resourceType)
        const transcript = asset.transcriptUrl
            ? await copyTranscript(asset.transcriptUrl, userId, folder)
            : undefined
        const doc = await MediaAssetModel.findOneAndUpdate(
            { _id: asset.id, userId },
            {
                url: uploaded.url,
                publicId: uploaded.publicId,
                resourceType,
                format: uploaded.format,
                bytes: uploaded.bytes,
                durationSec: uploaded.durationSec,
                width: uploaded.width,
                height: uploaded.height,
                transcriptUrl: transcript?.url,
                transcriptPublicId: transcript?.publicId,
                posterUrl: asset.type === "video" ? videoPosterUrl(uploaded.url) : undefined,
            },
            { new: true },
        )
        if (!doc) throw new NotFoundError("Asset not found")
        return toMediaAssetDto(doc)
    } catch (error) {
        await MediaAssetModel.deleteOne({ _id: asset.id, userId })
        throw error
    }
}

/** Drops the row of an asset that was never paid for, so no unpaid library entry survives. */
export async function discardMediaAsset(asset: MediaAssetDto, userId: string): Promise<void> {
    if (!asset.saved) return
    await MediaAssetModel.deleteOne({ _id: asset.id, userId })
}

type SortDirection = 1 | -1
type Filter = Record<string, unknown>

/** One keyset per sort: `key` is the primary sort value, `_id` always breaks ties. */
interface SortSpec {
    direction: SortDirection
    /** Document field the cursor key is read from and compared on. */
    field: "createdAt" | "title" | "durationSec"
    encodeKey: (doc: AssetDoc) => string
    parseKey: (raw: string) => Date | string | number | null
}

const REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g
const TITLE_COLLATION = { locale: "en", strength: 2 } as const
const FAVORITE_RANK_FIELD = "favoriteRank"

const parseTimestamp = (raw: string): Date => {
    const date = new Date(Number(raw))
    if (raw === "" || Number.isNaN(date.getTime())) throw new HttpError(400, "cursor: invalid")
    return date
}
const parseDuration = (raw: string): number | null => {
    if (raw === "") return null
    const value = Number(raw)
    if (Number.isNaN(value)) throw new HttpError(400, "cursor: invalid")
    return value
}
const createdAtKey = (doc: AssetDoc) => String(doc.createdAt.getTime())

const SORT_SPECS: Record<Exclude<MediaListSort, "favorites">, SortSpec> = {
    newest: {
        direction: -1,
        field: "createdAt",
        encodeKey: createdAtKey,
        parseKey: parseTimestamp,
    },
    oldest: { direction: 1, field: "createdAt", encodeKey: createdAtKey, parseKey: parseTimestamp },
    title: { direction: 1, field: "title", encodeKey: (doc) => doc.title, parseKey: (raw) => raw },
    longest: {
        direction: -1,
        field: "durationSec",
        encodeKey: (doc) => (doc.durationSec == null ? "" : String(doc.durationSec)),
        parseKey: parseDuration,
    },
}

function encodeCursor(key: string, doc: AssetDoc): string {
    return Buffer.from(`${key}${CURSOR_SEPARATOR}${doc._id.toString()}`).toString("base64url")
}

/** Splits at the last separator: titles may contain it, an ObjectId never does. */
function decodeCursor(cursor: string): { key: string; id: string } {
    const decoded = Buffer.from(cursor, "base64url").toString()
    const at = decoded.lastIndexOf(CURSOR_SEPARATOR)
    const id = decoded.slice(at + 1)
    if (at < 0 || !mongoose.isValidObjectId(id)) throw new HttpError(400, "cursor: invalid")
    return { key: decoded.slice(0, at), id }
}

/** Rows strictly after the cursor in `direction`, ties broken by _id so none repeat or skip. */
function keysetFilter(spec: SortSpec, cursor: string): Filter {
    const { key, id } = decodeCursor(cursor)
    const value = spec.parseKey(key)
    const op = spec.direction === 1 ? "$gt" : "$lt"
    const { field } = spec
    if (value === null) {
        // Rows without a duration sort last, ordered by _id among themselves.
        return { [field]: null, _id: { [op]: id } }
    }
    const after: Filter[] = [{ [field]: { [op]: value } }, { [field]: value, _id: { [op]: id } }]
    // Null durations come after every number when sorting longest first.
    return { $or: spec.field === "durationSec" ? [...after, { [field]: null }] : after }
}

function baseFilter(userId: string, options: ListAssetsOptions): Filter {
    const { type, feature, q, favorite, excludeFeatures = [] } = options
    return {
        userId,
        ...(type ? { type } : {}),
        ...(feature ? { feature } : {}),
        ...(!feature && excludeFeatures.length ? { feature: { $nin: excludeFeatures } } : {}),
        ...(favorite ? { favorite: true } : {}),
        ...(q ? { $or: searchClauses(q) } : {}),
    }
}

function searchClauses(q: string): Filter[] {
    const pattern = { $regex: q.replace(REGEX_SPECIAL_CHARS, "\\$&"), $options: "i" }
    return [{ title: pattern }, { prompt: pattern }, { lyrics: pattern }]
}

/** Combines the search $or with the cursor $or, which would otherwise overwrite each other. */
function withCursor(base: Filter, cursorFilter: Filter | null): Filter {
    if (!cursorFilter) return base
    if (!base.$or) return { ...base, ...cursorFilter }
    const { $or, ...rest } = base
    return { ...rest, $and: [{ $or }, cursorFilter] }
}

function sortOf(spec: SortSpec): Record<string, SortDirection> {
    return spec.field === "createdAt"
        ? { createdAt: spec.direction, _id: spec.direction }
        : { [spec.field]: spec.direction, _id: spec.direction }
}

function pageOf(docs: AssetDoc[], pageSize: number, keyOf: (doc: AssetDoc) => string) {
    const page = docs.slice(0, pageSize)
    const last = page[page.length - 1]
    return {
        items: page.map(toMediaAssetDto),
        nextCursor: docs.length > pageSize && last ? encodeCursor(keyOf(last), last) : null,
    }
}

async function listByKeyset(
    filter: Filter,
    spec: SortSpec,
    pageSize: number,
    collation: boolean,
): Promise<MediaAssetListResponse> {
    const query = collation
        ? MediaAssetModel.find(filter, null, { collation: TITLE_COLLATION })
        : MediaAssetModel.find(filter)
    const docs = await query.sort(sortOf(spec)).limit(pageSize + 1)
    return pageOf(docs, pageSize, spec.encodeKey)
}

const favoriteRankOf = (doc: AssetDoc) => (doc.favorite === true ? 1 : 0)
const favoriteKey = (doc: AssetDoc) => `${favoriteRankOf(doc)}:${doc.createdAt.getTime()}`

function favoritesCursorFilter(cursor: string): Filter {
    const { key, id } = decodeCursor(cursor)
    const [rankRaw = "", ms = ""] = key.split(":")
    const rank = Number(rankRaw)
    const createdAt = parseTimestamp(ms)
    if (rankRaw === "" || Number.isNaN(rank)) throw new HttpError(400, "cursor: invalid")
    const objectId = new mongoose.Types.ObjectId(id)
    return {
        $or: [
            { [FAVORITE_RANK_FIELD]: { $lt: rank } },
            { [FAVORITE_RANK_FIELD]: rank, createdAt: { $lt: createdAt } },
            { [FAVORITE_RANK_FIELD]: rank, createdAt, _id: { $lt: objectId } },
        ],
    }
}

/**
 * Favorites first, then newest. Rows saved before the favorite field existed count as not
 * favorite, which a plain sort on the field cannot do (it would rank them after `false`), so
 * the rank is computed in an aggregation over the user's rows (bounded by the history cap).
 */
async function listFavoritesFirst(
    filter: Filter,
    cursor: string | undefined,
    pageSize: number,
): Promise<MediaAssetListResponse> {
    const raw = await MediaAssetModel.aggregate([
        { $match: filter },
        { $addFields: { [FAVORITE_RANK_FIELD]: { $cond: [{ $eq: ["$favorite", true] }, 1, 0] } } },
        ...(cursor ? [{ $match: favoritesCursorFilter(cursor) }] : []),
        { $sort: { [FAVORITE_RANK_FIELD]: -1, createdAt: -1, _id: -1 } },
        { $limit: pageSize + 1 },
    ])
    return pageOf(
        raw.map((row) => MediaAssetModel.hydrate(row)),
        pageSize,
        favoriteKey,
    )
}

/** Newest first unless `sort` says otherwise; cursors are compound (sort key plus _id). */
export async function listMediaAssets(
    userId: string,
    options: ListAssetsOptions = {},
): Promise<MediaAssetListResponse> {
    const {
        cursor,
        limit = DEFAULT_PAGE_SIZE,
        sort = "newest",
        feature,
        excludeFeatures = [],
    } = options
    // A feature hidden by its studio flag never lists, whatever the filter says.
    if (feature && excludeFeatures.includes(feature)) return { items: [], nextCursor: null }
    const pageSize = Math.min(Math.max(limit, 1), MAX_PAGE_SIZE)
    const filter = baseFilter(userId, options)
    if (sort === "favorites") {
        return listFavoritesFirst(filter, cursor, pageSize)
    }
    const spec = SORT_SPECS[sort]
    const paged = withCursor(filter, cursor ? keysetFilter(spec, cursor) : null)
    return listByKeyset(paged, spec, pageSize, sort === "title")
}

/** Another user's id is indistinguishable from a missing one (404, never 403). */
export async function getMediaAsset(userId: string, id: string): Promise<MediaAssetDto> {
    return toMediaAssetDto(await findOwnedAsset(userId, id))
}

async function findOwnedAsset(userId: string, id: string): Promise<AssetDoc> {
    assertObjectId(id)
    const doc = await MediaAssetModel.findOne({ _id: id, userId })
    if (!doc) throw new NotFoundError("Asset not found")
    return doc
}

/**
 * Saves an exported edit as a new asset that points at its parent. It costs nothing and
 * counts toward the history cap, so a full history rejects it before any upload.
 */
export async function createVersion(
    userId: string,
    parentId: string,
    file: Buffer,
): Promise<MediaAssetDto> {
    const parent = await findOwnedAsset(userId, parentId)
    if (await isHistoryFull(userId)) {
        throw new HttpError(409, HISTORY_FULL_CODE)
    }
    const uploaded = await uploadMediaToCloudinary(file, buildMediaFolder(userId, parent.feature))
    const doc = await MediaAssetModel.create({
        userId,
        type: parent.type,
        feature: parent.feature,
        modelKey: parent.modelKey,
        title: parent.title,
        prompt: parent.prompt,
        lyrics: parent.lyrics,
        parentId: parent._id,
        url: uploaded.url,
        publicId: uploaded.publicId,
        resourceType: "video",
        format: uploaded.format,
        bytes: uploaded.bytes,
        durationSec: uploaded.durationSec,
        creditsCharged: 0,
        saved: true,
    })
    return toMediaAssetDto(doc)
}

/** The asset plus every version derived from it, found breadth-first and scoped to the user. */
async function collectWithDescendants(userId: string, root: AssetDoc): Promise<AssetDoc[]> {
    const all = [root]
    let frontier = [root._id]
    while (frontier.length > 0) {
        const children = await MediaAssetModel.find({ userId, parentId: { $in: frontier } })
        all.push(...children)
        frontier = children.map((child) => child._id)
    }
    return all
}

/** Removes the tree's Cloudinary files; resolves false when any delete failed (the files are orphaned). */
async function deleteTreeFiles(assets: AssetDoc[]): Promise<boolean> {
    const publicIdsOf = (resourceType: "image" | "video") =>
        assets
            .filter((a) => (a.resourceType ?? "video") === resourceType)
            .map((a) => a.publicId)
            .filter(Boolean)
    const outcomes = await Promise.all([
        deleteMediaByPublicIds(publicIdsOf("video"), "video"),
        deleteMediaByPublicIds(publicIdsOf("image"), "image"),
        deleteMediaByPublicIds(
            assets
                .map((a) => a.transcriptPublicId)
                .filter((publicId): publicId is string => !!publicId),
            "raw",
        ),
    ])
    return outcomes.every((ok) => ok !== false)
}

/** Removes the asset, its versions and their Cloudinary files, each under its own resource_type. */
async function removeAssetTree(userId: string, root: AssetDoc): Promise<boolean> {
    const assets = await collectWithDescendants(userId, root)
    const filesRemoved = await deleteTreeFiles(assets)
    await MediaAssetModel.deleteMany({ userId, _id: { $in: assets.map((a) => a._id) } })
    return filesRemoved
}

export async function deleteMediaAsset(userId: string, id: string): Promise<void> {
    await removeAssetTree(userId, await findOwnedAsset(userId, id))
}

/** Renames and/or favorites an owned asset; prompt, lyrics and params are never touched. */
export async function updateMediaAsset(
    userId: string,
    id: string,
    patch: MediaAssetPatch,
): Promise<MediaAssetDto> {
    assertObjectId(id)
    const changes = {
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.favorite !== undefined ? { favorite: patch.favorite } : {}),
    }
    const doc = await MediaAssetModel.findOneAndUpdate(
        { _id: id, userId },
        { $set: changes },
        { new: true },
    )
    if (!doc) throw new NotFoundError("Asset not found")
    return toMediaAssetDto(doc)
}

async function deleteOne(userId: string, id: string): Promise<MediaAssetDeleteResult> {
    try {
        const filesRemoved = await removeAssetTree(userId, await findOwnedAsset(userId, id))
        return { id, status: "deleted", cloudinaryFailed: !filesRemoved }
    } catch (error) {
        if (error instanceof NotFoundError) {
            return { id, status: "not_found", cloudinaryFailed: false }
        }
        throw error
    }
}

/**
 * Deletes each owned asset (with its versions) one after another, since versions can overlap
 * between ids. Unknown and foreign ids report not_found, matching the single delete's 404.
 */
export async function deleteMediaAssets(
    userId: string,
    ids: string[],
): Promise<MediaAssetBulkDeleteResponse> {
    const results: MediaAssetDeleteResult[] = []
    for (const id of new Set(ids)) {
        results.push(await deleteOne(userId, id))
    }
    return { results }
}
