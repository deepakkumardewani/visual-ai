import { beforeEach, describe, expect, it, vi } from "vitest"

import { FeatureType, HISTORY_CAP, PLAN } from "@visual-ai/shared"
import type { MediaAssetDto } from "@visual-ai/shared"

const MediaAssetModel = vi.hoisted(() => ({
    create: vi.fn(),
    countDocuments: vi.fn(),
    findOneAndUpdate: vi.fn(),
    deleteOne: vi.fn(),
    deleteMany: vi.fn(),
    findOne: vi.fn(),
    find: vi.fn(),
    aggregate: vi.fn(),
    hydrate: vi.fn((row: unknown) => row),
}))
const User = vi.hoisted(() => ({ findOne: vi.fn() }))
const uploadMediaToCloudinary = vi.hoisted(() => vi.fn())
const deleteMediaByPublicIds = vi.hoisted(() => vi.fn())
const resolveUserIsPro = vi.hoisted(() => vi.fn())
const isE2eUser = vi.hoisted(() => vi.fn(() => false))

vi.mock("../models/media-asset.js", () => ({ MediaAssetModel }))
vi.mock("../models/user.js", () => ({ UserModel: User }))
vi.mock("../utils/cloudinary.js", () => ({
    uploadMediaToCloudinary,
    buildMediaFolder: (userId: string, feature: string) => `base/${userId}/${feature}`,
}))
vi.mock("../lib/e2e-user.js", () => ({ isE2eUser }))
vi.mock("./cloudinary-service.js", () => ({ deleteMediaByPublicIds }))
vi.mock("./generation-service.js", () => ({ resolveUserIsPro }))
vi.mock("../lib/logger.js", () => ({
    createLogger: () => ({ debug: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

const service = await import("./media-asset-service.js")

const OID_A = "507f1f77bcf86cd799439011"
const OID_B = "507f1f77bcf86cd799439012"
const OID_C = "507f1f77bcf86cd799439013"
const CREATED = new Date("2026-01-02T03:04:05.000Z")

function doc(overrides: Record<string, unknown> = {}) {
    return {
        _id: { toString: () => OID_A },
        type: "audio",
        feature: FeatureType.MUSIC,
        modelKey: "LYRIA_2",
        title: "calm piano",
        url: "https://res.example.com/a.mp3",
        publicId: "base/u/music/a",
        prompt: "calm piano",
        creditsCharged: 12,
        saved: true,
        createdAt: CREATED,
        ...overrides,
    }
}

function setHistory(images: number, media: number) {
    User.findOne.mockReturnValue({
        lean: async () => ({ history: Array.from({ length: images }, () => ({})) }),
    })
    MediaAssetModel.countDocuments.mockResolvedValue(media)
}

/** find() returns a chainable query that resolves to the given rows. */
function setFind(rows: unknown[]) {
    const limit = vi.fn(async () => rows)
    const sort = vi.fn(() => ({ limit }))
    MediaAssetModel.find.mockReturnValueOnce({ sort })
    return { sort, limit }
}

const persistArgs = {
    userId: "user_1",
    jobId: "job_1",
    modelKey: "LYRIA_2",
    featureType: FeatureType.MUSIC,
    prompt: "calm piano",
    outputUrl: "https://replicate.example/out.mp3",
    creditsCharged: 12,
}

beforeEach(() => {
    vi.clearAllMocks()
    resolveUserIsPro.mockResolvedValue(false)
    setHistory(0, 0)
})

describe("toMediaAssetDto", () => {
    it("maps every stored field and keeps publicId and params server-side", () => {
        const dto = service.toMediaAssetDto(
            doc({
                format: "mp3",
                bytes: 10,
                durationSec: 5,
                width: 1,
                height: 2,
                posterUrl: "p",
                transcriptUrl: "t",
                lyrics: "la",
                parentId: { toString: () => OID_B },
                params: { secret: "x" },
            }) as never,
        )

        expect(dto).toEqual({
            id: OID_A,
            type: "audio",
            feature: FeatureType.MUSIC,
            modelKey: "LYRIA_2",
            title: "calm piano",
            url: "https://res.example.com/a.mp3",
            format: "mp3",
            bytes: 10,
            durationSec: 5,
            width: 1,
            height: 2,
            posterUrl: "p",
            transcriptUrl: "t",
            prompt: "calm piano",
            lyrics: "la",
            parentId: OID_B,
            creditsCharged: 12,
            saved: true,
            favorite: false,
            createdAt: "2026-01-02T03:04:05.000Z",
        })
        expect(dto).not.toHaveProperty("publicId")
        expect(dto).not.toHaveProperty("params")
    })

    it("leaves absent optional fields undefined and drops an empty prompt", () => {
        const dto = service.toMediaAssetDto(doc({ prompt: "", format: null }) as never)

        expect(dto.format).toBeUndefined()
        expect(dto.prompt).toBeUndefined()
        expect(dto.parentId).toBeUndefined()
    })
})

describe("countUserHistory", () => {
    it("adds embedded image history and media rows", async () => {
        setHistory(3, 4)

        expect(await service.countUserHistory("user_1")).toBe(7)
        expect(MediaAssetModel.countDocuments).toHaveBeenCalledWith({ userId: "user_1" })
    })

    it("counts only media when the user has no document", async () => {
        User.findOne.mockReturnValue({ lean: async () => null })
        MediaAssetModel.countDocuments.mockResolvedValue(2)

        expect(await service.countUserHistory("user_1")).toBe(2)
    })

    it("counts only media when history is missing", async () => {
        User.findOne.mockReturnValue({ lean: async () => ({}) })
        MediaAssetModel.countDocuments.mockResolvedValue(1)

        expect(await service.countUserHistory("user_1")).toBe(1)
    })
})

describe("persistMediaAsset", () => {
    const freeCap = HISTORY_CAP[PLAN.FREE]

    it("creates the row with mapped fields when below the cap", async () => {
        MediaAssetModel.create.mockResolvedValue(doc({ url: persistArgs.outputUrl }))

        const result = await service.persistMediaAsset({ ...persistArgs, params: { seed: 1 } })

        expect(MediaAssetModel.create).toHaveBeenCalledWith({
            type: "audio",
            feature: FeatureType.MUSIC,
            modelKey: "LYRIA_2",
            title: "calm piano",
            url: persistArgs.outputUrl,
            prompt: "calm piano",
            creditsCharged: 12,
            userId: "user_1",
            jobId: "job_1",
            params: { seed: 1 },
            saved: true,
        })
        expect(result.saved).toBe(true)
        expect(result.id).toBe(OID_A)
    })

    it("truncates the title to 60 characters", async () => {
        MediaAssetModel.create.mockResolvedValue(doc())

        await service.persistMediaAsset({ ...persistArgs, prompt: "x".repeat(100) })

        expect(MediaAssetModel.create.mock.calls[0][0].title).toBe("x".repeat(60))
    })

    it.each([FeatureType.VIDEO, FeatureType.WATERMARK_VIDEO, FeatureType.AUTOCAPTION])(
        "stores %s as a video",
        async (featureType) => {
            MediaAssetModel.create.mockResolvedValue(doc())

            await service.persistMediaAsset({ ...persistArgs, featureType })

            expect(MediaAssetModel.create.mock.calls[0][0].type).toBe("video")
        },
    )

    it("saves at cap-1", async () => {
        setHistory(freeCap - 1, 0)
        MediaAssetModel.create.mockResolvedValue(doc())

        const result = await service.persistMediaAsset(persistArgs)

        expect(result.saved).toBe(true)
        expect(MediaAssetModel.create).toHaveBeenCalledTimes(1)
    })

    it.each([freeCap, freeCap + 1])(
        "returns the asset unsaved and writes no row at count %i",
        async (count) => {
            setHistory(count - 2, 2)

            const result = await service.persistMediaAsset(persistArgs)

            expect(MediaAssetModel.create).not.toHaveBeenCalled()
            expect(result).toMatchObject({
                id: "job_1",
                saved: false,
                url: persistArgs.outputUrl,
                creditsCharged: 12,
            })
        },
    )

    it("applies the higher Pro cap", async () => {
        resolveUserIsPro.mockResolvedValue(true)
        setHistory(freeCap, 0)
        MediaAssetModel.create.mockResolvedValue(doc())

        const result = await service.persistMediaAsset(persistArgs)

        expect(result.saved).toBe(true)
    })
})

describe("copyMediaAssetToCloudinary", () => {
    const asset = { id: OID_A, feature: FeatureType.MUSIC, url: "https://tmp/x", saved: true }

    it("returns an unsaved asset untouched without uploading", async () => {
        const unsaved = { ...asset, saved: false } as unknown as MediaAssetDto

        expect(await service.copyMediaAssetToCloudinary(unsaved, "user_1")).toBe(unsaved)
        expect(uploadMediaToCloudinary).not.toHaveBeenCalled()
    })

    it("uses a fake upload for an e2e user without calling Cloudinary", async () => {
        isE2eUser.mockReturnValueOnce(true)
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc())

        await service.copyMediaAssetToCloudinary(asset as unknown as MediaAssetDto, "user_e2e")

        expect(uploadMediaToCloudinary).not.toHaveBeenCalled()
        const update = MediaAssetModel.findOneAndUpdate.mock.calls[0][1]
        expect(update.url).toContain("fake-cloudinary.invalid")
    })

    it("uploads to the user's folder and updates the owned row", async () => {
        uploadMediaToCloudinary.mockResolvedValue({
            url: "https://res/perm.mp3",
            publicId: "pid",
            format: "mp3",
            bytes: 9,
            durationSec: 3,
        })
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc({ url: "https://res/perm.mp3" }))

        const result = await service.copyMediaAssetToCloudinary(
            asset as unknown as MediaAssetDto,
            "user_1",
        )

        expect(uploadMediaToCloudinary).toHaveBeenCalledWith(
            "https://tmp/x",
            `base/user_1/${FeatureType.MUSIC}`,
            "video",
        )
        const [filter, update, options] = MediaAssetModel.findOneAndUpdate.mock.calls[0]
        expect(filter).toEqual({ _id: OID_A, userId: "user_1" })
        expect(update).toMatchObject({
            url: "https://res/perm.mp3",
            publicId: "pid",
            resourceType: "video",
            bytes: 9,
        })
        expect(options).toEqual({ new: true })
        expect(result.url).toBe("https://res/perm.mp3")
    })

    it("removes the row and rethrows when the upload fails", async () => {
        uploadMediaToCloudinary.mockRejectedValue(new Error("upload down"))

        await expect(
            service.copyMediaAssetToCloudinary(asset as unknown as MediaAssetDto, "user_1"),
        ).rejects.toThrow("upload down")
        expect(MediaAssetModel.deleteOne).toHaveBeenCalledWith({ _id: OID_A, userId: "user_1" })
    })

    it("removes the row and throws not found when the row vanished", async () => {
        uploadMediaToCloudinary.mockResolvedValue({ url: "u", publicId: "p", bytes: 1 })
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(null)

        await expect(
            service.copyMediaAssetToCloudinary(asset as unknown as MediaAssetDto, "user_1"),
        ).rejects.toThrow("Asset not found")
        expect(MediaAssetModel.deleteOne).toHaveBeenCalledTimes(1)
    })
})

describe("discardMediaAsset", () => {
    it("deletes the owned row of a saved asset", async () => {
        await service.discardMediaAsset({ id: OID_A, saved: true } as MediaAssetDto, "user_1")

        expect(MediaAssetModel.deleteOne).toHaveBeenCalledWith({ _id: OID_A, userId: "user_1" })
    })

    it("does nothing for an unsaved asset", async () => {
        await service.discardMediaAsset({ id: "job_1", saved: false } as MediaAssetDto, "user_1")

        expect(MediaAssetModel.deleteOne).not.toHaveBeenCalled()
    })
})

describe("listMediaAssets", () => {
    const row = (id: string, ms: number) =>
        doc({ _id: { toString: () => id }, createdAt: new Date(ms) })

    it("scopes by user, sorts newest first and defaults the page size", async () => {
        const { sort, limit } = setFind([])

        const result = await service.listMediaAssets("user_1")

        expect(MediaAssetModel.find).toHaveBeenCalledWith({ userId: "user_1" })
        expect(sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 })
        expect(limit).toHaveBeenCalledWith(service.DEFAULT_PAGE_SIZE + 1)
        expect(result).toEqual({ items: [], nextCursor: null })
    })

    it("filters by type", async () => {
        setFind([])

        await service.listMediaAssets("user_1", { type: "video" })

        expect(MediaAssetModel.find).toHaveBeenCalledWith({ userId: "user_1", type: "video" })
    })

    it("clamps the limit into 1..MAX_PAGE_SIZE", async () => {
        const high = setFind([])
        await service.listMediaAssets("user_1", { limit: 9999 })
        expect(high.limit).toHaveBeenCalledWith(service.MAX_PAGE_SIZE + 1)

        const low = setFind([])
        await service.listMediaAssets("user_1", { limit: 0 })
        expect(low.limit).toHaveBeenCalledWith(2)
    })

    it("returns a next cursor that round-trips into the following query", async () => {
        setFind([row(OID_A, 3000), row(OID_B, 2000), row(OID_C, 1000)])

        const page = await service.listMediaAssets("user_1", { limit: 2 })

        expect(page.items.map((i) => i.id)).toEqual([OID_A, OID_B])
        expect(page.nextCursor).not.toBeNull()

        setFind([])
        await service.listMediaAssets("user_1", { cursor: page.nextCursor! })
        expect(MediaAssetModel.find).toHaveBeenLastCalledWith({
            userId: "user_1",
            $or: [
                { createdAt: { $lt: new Date(2000) } },
                { createdAt: new Date(2000), _id: { $lt: OID_B } },
            ],
        })
    })

    it("has no next cursor when the rows fit in one page", async () => {
        setFind([row(OID_A, 3000)])

        const page = await service.listMediaAssets("user_1", { limit: 2 })

        expect(page.nextCursor).toBeNull()
    })

    it.each([
        ["not base64 of a pair", "garbage"],
        ["bad timestamp", Buffer.from(`abc_${OID_A}`).toString("base64url")],
        ["missing id", Buffer.from("123").toString("base64url")],
        ["bad id", Buffer.from("123_nope").toString("base64url")],
    ])("rejects an invalid cursor (%s) with 400", async (_name, cursor) => {
        await expect(service.listMediaAssets("user_1", { cursor })).rejects.toMatchObject({
            statusCode: 400,
        })
        expect(MediaAssetModel.find).not.toHaveBeenCalled()
    })
})

describe("getMediaAsset", () => {
    it("returns the owned asset as a DTO", async () => {
        MediaAssetModel.findOne.mockResolvedValue(doc())

        const dto = await service.getMediaAsset("user_1", OID_A)

        expect(MediaAssetModel.findOne).toHaveBeenCalledWith({ _id: OID_A, userId: "user_1" })
        expect(dto.id).toBe(OID_A)
    })

    it("returns 404 for another user's or a missing asset", async () => {
        MediaAssetModel.findOne.mockResolvedValue(null)

        await expect(service.getMediaAsset("user_2", OID_A)).rejects.toMatchObject({
            statusCode: 404,
        })
    })

    it("returns 404 for a malformed id without querying", async () => {
        await expect(service.getMediaAsset("user_1", "not-an-id")).rejects.toMatchObject({
            statusCode: 404,
        })
        expect(MediaAssetModel.findOne).not.toHaveBeenCalled()
    })
})

describe("createVersion", () => {
    const parent = doc({ lyrics: "la", modelKey: "LYRIA_2" })

    it("creates a zero-credit child pointing at the parent", async () => {
        MediaAssetModel.findOne.mockResolvedValue(parent)
        uploadMediaToCloudinary.mockResolvedValue({
            url: "https://res/v.mp3",
            publicId: "vp",
            format: "mp3",
            bytes: 5,
            durationSec: 2,
        })
        MediaAssetModel.create.mockResolvedValue(doc({ url: "https://res/v.mp3" }))
        const file = Buffer.from("edit")

        await service.createVersion("user_1", OID_A, file)

        expect(uploadMediaToCloudinary).toHaveBeenCalledWith(
            file,
            `base/user_1/${FeatureType.MUSIC}`,
        )
        expect(MediaAssetModel.create).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: "user_1",
                parentId: parent._id,
                creditsCharged: 0,
                saved: true,
                publicId: "vp",
                resourceType: "video",
                lyrics: "la",
                title: "calm piano",
            }),
        )
    })

    it("rejects with 409 HISTORY_FULL before uploading when at the cap", async () => {
        MediaAssetModel.findOne.mockResolvedValue(parent)
        setHistory(HISTORY_CAP[PLAN.FREE], 0)

        await expect(
            service.createVersion("user_1", OID_A, Buffer.from("x")),
        ).rejects.toMatchObject({ statusCode: 409, message: service.HISTORY_FULL_CODE })
        expect(uploadMediaToCloudinary).not.toHaveBeenCalled()
        expect(MediaAssetModel.create).not.toHaveBeenCalled()
    })

    it("returns 404 for another user's parent and uploads nothing", async () => {
        MediaAssetModel.findOne.mockResolvedValue(null)

        await expect(
            service.createVersion("user_2", OID_A, Buffer.from("x")),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(uploadMediaToCloudinary).not.toHaveBeenCalled()
    })
})

describe("deleteMediaAsset", () => {
    it("returns 404 for another user's asset and deletes nothing", async () => {
        MediaAssetModel.findOne.mockResolvedValue(null)

        await expect(service.deleteMediaAsset("user_2", OID_A)).rejects.toMatchObject({
            statusCode: 404,
        })
        expect(deleteMediaByPublicIds).not.toHaveBeenCalled()
        expect(MediaAssetModel.deleteMany).not.toHaveBeenCalled()
    })

    it("cascades through every generation of versions and deletes the video resources", async () => {
        const root = doc({ _id: { toString: () => OID_A, id: "A" }, publicId: "p-root" })
        const child = doc({ _id: { toString: () => OID_B, id: "B" }, publicId: "p-child" })
        const grandchild = doc({ _id: { toString: () => OID_C, id: "C" }, publicId: "" })
        MediaAssetModel.findOne.mockResolvedValue(root)
        MediaAssetModel.find
            .mockResolvedValueOnce([child])
            .mockResolvedValueOnce([grandchild])
            .mockResolvedValueOnce([])

        await service.deleteMediaAsset("user_1", OID_A)

        expect(MediaAssetModel.find).toHaveBeenNthCalledWith(1, {
            userId: "user_1",
            parentId: { $in: [root._id] },
        })
        expect(MediaAssetModel.find).toHaveBeenNthCalledWith(2, {
            userId: "user_1",
            parentId: { $in: [child._id] },
        })
        expect(deleteMediaByPublicIds).toHaveBeenCalledWith(["p-root", "p-child"], "video")
        expect(MediaAssetModel.deleteMany).toHaveBeenCalledWith({
            userId: "user_1",
            _id: { $in: [root._id, child._id, grandchild._id] },
        })
    })
})

describe("listMediaAssets sorts and filters", () => {
    const row = (id: string, overrides: Record<string, unknown> = {}) =>
        doc({ _id: { toString: () => id }, ...overrides })

    /** Lists one page of two with a third row present, then returns the cursor and next filter. */
    async function pageThenNextFilter(
        sort: "newest" | "oldest" | "title" | "longest",
        rows: unknown[],
    ) {
        setFind(rows)
        const page = await service.listMediaAssets("user_1", { sort, limit: 2 })
        setFind([])
        await service.listMediaAssets("user_1", { sort, cursor: page.nextCursor! })
        return { page, filter: MediaAssetModel.find.mock.lastCall![0] }
    }

    it("oldest sorts ascending and pages with $gt across equal timestamps", async () => {
        const sorted = setFind([])
        await service.listMediaAssets("user_1", { sort: "oldest" })
        expect(sorted.sort).toHaveBeenCalledWith({ createdAt: 1, _id: 1 })

        const { page, filter } = await pageThenNextFilter("oldest", [
            row(OID_A, { createdAt: new Date(1000) }),
            row(OID_B, { createdAt: new Date(1000) }),
            row(OID_C, { createdAt: new Date(1000) }),
        ])

        expect(page.items.map((i) => i.id)).toEqual([OID_A, OID_B])
        expect(filter).toEqual({
            userId: "user_1",
            $or: [
                { createdAt: { $gt: new Date(1000) } },
                { createdAt: new Date(1000), _id: { $gt: OID_B } },
            ],
        })
    })

    it("title sorts case-insensitively via collation and pages on title then id", async () => {
        const first = setFind([])
        await service.listMediaAssets("user_1", { sort: "title" })
        expect(MediaAssetModel.find).toHaveBeenCalledWith({ userId: "user_1" }, null, {
            collation: { locale: "en", strength: 2 },
        })
        expect(first.sort).toHaveBeenCalledWith({ title: 1, _id: 1 })

        const { page, filter } = await pageThenNextFilter("title", [
            row(OID_A, { title: "same" }),
            row(OID_B, { title: "same" }),
            row(OID_C, { title: "same" }),
        ])

        expect(page.items).toHaveLength(2)
        expect(filter).toEqual({
            userId: "user_1",
            $or: [{ title: { $gt: "same" } }, { title: "same", _id: { $gt: OID_B } }],
        })
    })

    it("title cursors survive a title that contains the cursor separator", async () => {
        const { filter } = await pageThenNextFilter("title", [
            row(OID_A, { title: "a_b" }),
            row(OID_B, { title: "snake_case_title" }),
            row(OID_C, { title: "z" }),
        ])

        expect(filter.$or[0]).toEqual({ title: { $gt: "snake_case_title" } })
    })

    it("longest sorts by duration descending and lets null durations follow every number", async () => {
        const first = setFind([])
        await service.listMediaAssets("user_1", { sort: "longest" })
        expect(first.sort).toHaveBeenCalledWith({ durationSec: -1, _id: -1 })

        const { filter } = await pageThenNextFilter("longest", [
            row(OID_A, { durationSec: 30 }),
            row(OID_B, { durationSec: 12.5 }),
            row(OID_C, { durationSec: 3 }),
        ])

        expect(filter).toEqual({
            userId: "user_1",
            $or: [
                { durationSec: { $lt: 12.5 } },
                { durationSec: 12.5, _id: { $lt: OID_B } },
                { durationSec: null },
            ],
        })
    })

    it("longest pages through the null-duration tail by id alone", async () => {
        const { filter } = await pageThenNextFilter("longest", [
            row(OID_A, { durationSec: null }),
            row(OID_B, { durationSec: undefined }),
            row(OID_C, { durationSec: null }),
        ])

        expect(filter).toEqual({ userId: "user_1", durationSec: null, _id: { $lt: OID_B } })
    })

    it("rejects a non-numeric duration cursor with 400", async () => {
        const cursor = Buffer.from(`abc_${OID_A}`).toString("base64url")

        await expect(
            service.listMediaAssets("user_1", { sort: "longest", cursor }),
        ).rejects.toMatchObject({ statusCode: 400 })
    })

    it("rejects an empty timestamp cursor with 400", async () => {
        const cursor = Buffer.from(`_${OID_A}`).toString("base64url")

        await expect(service.listMediaAssets("user_1", { cursor })).rejects.toMatchObject({
            statusCode: 400,
        })
    })

    it("filters by feature and ignores excludeFeatures once a feature is chosen", async () => {
        setFind([])

        await service.listMediaAssets("user_1", {
            feature: FeatureType.MUSIC,
            excludeFeatures: [FeatureType.VIDEO],
        })

        expect(MediaAssetModel.find).toHaveBeenCalledWith({
            userId: "user_1",
            feature: FeatureType.MUSIC,
        })
    })

    it("hides excluded features with $nin when no feature is chosen", async () => {
        setFind([])

        await service.listMediaAssets("user_1", { excludeFeatures: [FeatureType.VIDEO] })

        expect(MediaAssetModel.find).toHaveBeenCalledWith({
            userId: "user_1",
            feature: { $nin: [FeatureType.VIDEO] },
        })
    })

    it("returns an empty page without querying when the chosen feature is hidden", async () => {
        const result = await service.listMediaAssets("user_1", {
            feature: FeatureType.VIDEO,
            excludeFeatures: [FeatureType.VIDEO],
        })

        expect(result).toEqual({ items: [], nextCursor: null })
        expect(MediaAssetModel.find).not.toHaveBeenCalled()
        expect(MediaAssetModel.aggregate).not.toHaveBeenCalled()
    })

    it("filters favorites only when asked", async () => {
        setFind([])
        await service.listMediaAssets("user_1", { favorite: true })
        expect(MediaAssetModel.find).toHaveBeenLastCalledWith({ userId: "user_1", favorite: true })

        setFind([])
        await service.listMediaAssets("user_1", { favorite: false })
        expect(MediaAssetModel.find).toHaveBeenLastCalledWith({ userId: "user_1" })
    })

    it("escapes regex metacharacters in q and searches title, prompt and lyrics", async () => {
        setFind([])

        await service.listMediaAssets("user_1", { q: "a.b*(c)[d]+?^$|{}\\" })

        const [{ $or }] = MediaAssetModel.find.mock.lastCall!
        const pattern = { $regex: "a\\.b\\*\\(c\\)\\[d\\]\\+\\?\\^\\$\\|\\{\\}\\\\", $options: "i" }
        expect($or).toEqual([{ title: pattern }, { prompt: pattern }, { lyrics: pattern }])
        const regex = new RegExp(pattern.$regex, "i")
        expect(regex.test("xA.B*(C)[D]+?^$|{}\\y")).toBe(true)
        expect(regex.test("aXb")).toBe(false)
    })

    it("keeps the search $or and the cursor $or apart under $and", async () => {
        setFind([
            row(OID_A, { createdAt: new Date(3000) }),
            row(OID_B, { createdAt: new Date(2000) }),
            row(OID_C, { createdAt: new Date(1000) }),
        ])
        const page = await service.listMediaAssets("user_1", { q: "piano", limit: 2 })
        setFind([])

        await service.listMediaAssets("user_1", { q: "piano", cursor: page.nextCursor! })

        const pattern = { $regex: "piano", $options: "i" }
        expect(MediaAssetModel.find).toHaveBeenLastCalledWith({
            userId: "user_1",
            $and: [
                { $or: [{ title: pattern }, { prompt: pattern }, { lyrics: pattern }] },
                {
                    $or: [
                        { createdAt: { $lt: new Date(2000) } },
                        { createdAt: new Date(2000), _id: { $lt: OID_B } },
                    ],
                },
            ],
        })
    })
})

describe("listMediaAssets favorites sort", () => {
    const row = (id: string, favorite: boolean | undefined, ms: number) =>
        doc({ _id: { toString: () => id }, favorite, createdAt: new Date(ms) })

    it("ranks favorites first through an aggregation scoped to the user", async () => {
        MediaAssetModel.aggregate.mockResolvedValue([row(OID_A, true, 1000)])

        const result = await service.listMediaAssets("user_1", {
            sort: "favorites",
            favorite: true,
            limit: 5,
        })

        const pipeline = MediaAssetModel.aggregate.mock.calls[0]![0]
        expect(pipeline[0]).toEqual({ $match: { userId: "user_1", favorite: true } })
        expect(pipeline[1].$addFields.favoriteRank).toEqual({
            $cond: [{ $eq: ["$favorite", true] }, 1, 0],
        })
        expect(pipeline.at(-2)).toEqual({ $sort: { favoriteRank: -1, createdAt: -1, _id: -1 } })
        expect(pipeline.at(-1)).toEqual({ $limit: 6 })
        expect(result.items.map((i) => i.id)).toEqual([OID_A])
        expect(result.nextCursor).toBeNull()
        expect(MediaAssetModel.find).not.toHaveBeenCalled()
    })

    it("pages across equal timestamps and counts legacy rows without the field as rank 0", async () => {
        MediaAssetModel.aggregate.mockResolvedValueOnce([
            row(OID_A, true, 5000),
            row(OID_B, undefined, 5000),
            row(OID_C, false, 5000),
        ])

        const page = await service.listMediaAssets("user_1", { sort: "favorites", limit: 2 })
        expect(page.items.map((i) => i.favorite)).toEqual([true, false])
        expect(page.nextCursor).not.toBeNull()

        MediaAssetModel.aggregate.mockResolvedValueOnce([])
        await service.listMediaAssets("user_1", { sort: "favorites", cursor: page.nextCursor! })

        const pipeline = MediaAssetModel.aggregate.mock.calls[1]![0]
        const cursorMatch = pipeline[2].$match.$or
        expect(cursorMatch[0]).toEqual({ favoriteRank: { $lt: 0 } })
        expect(cursorMatch[1]).toEqual({ favoriteRank: 0, createdAt: { $lt: new Date(5000) } })
        expect(cursorMatch[2].favoriteRank).toBe(0)
        expect(cursorMatch[2].createdAt).toEqual(new Date(5000))
        expect(String(cursorMatch[2]._id.$lt)).toBe(OID_B)
    })

    it.each([
        ["a non-numeric rank", "x:1000"],
        ["a missing timestamp", "1"],
        ["a bad timestamp", "1:abc"],
        ["an empty rank", ":1000"],
    ])("rejects a favorites cursor with %s with 400", async (_name, key) => {
        const cursor = Buffer.from(`${key}_${OID_A}`).toString("base64url")

        await expect(
            service.listMediaAssets("user_1", { sort: "favorites", cursor }),
        ).rejects.toMatchObject({ statusCode: 400 })
        expect(MediaAssetModel.aggregate).not.toHaveBeenCalled()
    })
})

describe("updateMediaAsset", () => {
    it("renames and favorites an owned asset in one write", async () => {
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc({ title: "New", favorite: true }))

        const dto = await service.updateMediaAsset("user_1", OID_A, {
            title: "New",
            favorite: true,
        })

        expect(MediaAssetModel.findOneAndUpdate).toHaveBeenCalledWith(
            { _id: OID_A, userId: "user_1" },
            { $set: { title: "New", favorite: true } },
            { new: true },
        )
        expect(dto).toMatchObject({ title: "New", favorite: true })
    })

    it("sets only the favorite flag, including un-favoriting with false", async () => {
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc({ favorite: false }))

        await service.updateMediaAsset("user_1", OID_A, { favorite: false })

        expect(MediaAssetModel.findOneAndUpdate.mock.calls[0]![1]).toEqual({
            $set: { favorite: false },
        })
    })

    it("sets only the title and never touches prompt, lyrics or params", async () => {
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc({ title: "T" }))

        await service.updateMediaAsset("user_1", OID_A, { title: "T" })

        expect(MediaAssetModel.findOneAndUpdate.mock.calls[0]![1]).toEqual({ $set: { title: "T" } })
    })

    it("returns 404 for another user's or a missing asset", async () => {
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(null)

        await expect(
            service.updateMediaAsset("user_2", OID_A, { favorite: true }),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(MediaAssetModel.findOneAndUpdate).toHaveBeenCalledWith(
            { _id: OID_A, userId: "user_2" },
            expect.anything(),
            expect.anything(),
        )
    })

    it("returns 404 for a malformed id without querying", async () => {
        await expect(
            service.updateMediaAsset("user_1", "nope", { favorite: true }),
        ).rejects.toMatchObject({ statusCode: 404 })
        expect(MediaAssetModel.findOneAndUpdate).not.toHaveBeenCalled()
    })
})

describe("deleteMediaAssets", () => {
    beforeEach(() => {
        MediaAssetModel.find.mockResolvedValue([])
        deleteMediaByPublicIds.mockResolvedValue(true)
    })

    it("reports per-id results for owned, foreign, unknown and malformed ids", async () => {
        MediaAssetModel.findOne.mockImplementation(async ({ _id }: { _id: string }) =>
            _id === OID_A ? doc({ _id: { toString: () => OID_A } }) : null,
        )

        const out = await service.deleteMediaAssets("user_1", [OID_A, OID_B, "nope"])

        expect(out).toEqual({
            results: [
                { id: OID_A, status: "deleted", cloudinaryFailed: false },
                { id: OID_B, status: "not_found", cloudinaryFailed: false },
                { id: "nope", status: "not_found", cloudinaryFailed: false },
            ],
        })
        expect(MediaAssetModel.deleteMany).toHaveBeenCalledTimes(1)
    })

    it("deletes a repeated id once", async () => {
        MediaAssetModel.findOne.mockResolvedValue(doc())

        const out = await service.deleteMediaAssets("user_1", [OID_A, OID_A])

        expect(out.results).toHaveLength(1)
        expect(MediaAssetModel.findOne).toHaveBeenCalledTimes(1)
    })

    it("flags cloudinaryFailed but still removes the row when a file delete fails", async () => {
        MediaAssetModel.findOne.mockResolvedValue(doc())
        deleteMediaByPublicIds.mockResolvedValue(false)

        const out = await service.deleteMediaAssets("user_1", [OID_A])

        expect(out.results).toEqual([{ id: OID_A, status: "deleted", cloudinaryFailed: true }])
        expect(MediaAssetModel.deleteMany).toHaveBeenCalled()
    })

    it("files images, videos and transcripts under their own resource types", async () => {
        MediaAssetModel.findOne.mockResolvedValue(
            doc({
                resourceType: "image",
                publicId: "p-img",
                transcriptPublicId: "p-txt",
            }),
        )
        MediaAssetModel.find.mockResolvedValueOnce([
            doc({ _id: { toString: () => OID_B }, resourceType: undefined, publicId: "p-vid" }),
        ])

        await service.deleteMediaAssets("user_1", [OID_A])

        expect(deleteMediaByPublicIds).toHaveBeenCalledWith(["p-vid"], "video")
        expect(deleteMediaByPublicIds).toHaveBeenCalledWith(["p-img"], "image")
        expect(deleteMediaByPublicIds).toHaveBeenCalledWith(["p-txt"], "raw")
    })

    it("rethrows an unexpected failure instead of reporting it as not found", async () => {
        MediaAssetModel.findOne.mockRejectedValue(new Error("db down"))

        await expect(service.deleteMediaAssets("user_1", [OID_A])).rejects.toThrow("db down")
    })
})

describe("copyMediaAssetToCloudinary transcripts and posters", () => {
    const saved = (overrides: Partial<MediaAssetDto> = {}) =>
        ({
            id: OID_A,
            type: "video",
            feature: FeatureType.AUTOCAPTION,
            url: "https://provider.example/out.mp4",
            transcriptUrl: "https://provider.example/out.txt",
            saved: true,
            ...overrides,
        }) as MediaAssetDto

    const uploaded = {
        url: "https://res.example.com/video/upload/v1/x.mp4",
        publicId: "x",
        format: "mp4",
        bytes: 1,
    }

    it("copies the transcript as a raw file under the transcripts folder and adds a poster", async () => {
        uploadMediaToCloudinary
            .mockResolvedValueOnce(uploaded)
            .mockResolvedValueOnce({ url: "https://res.example.com/t.txt", publicId: "t" })
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc({ type: "video" }))

        await service.copyMediaAssetToCloudinary(saved(), "user_1")

        expect(uploadMediaToCloudinary).toHaveBeenNthCalledWith(
            2,
            "https://provider.example/out.txt",
            "base/user_1/autocaption/transcripts",
            "raw",
        )
        expect(MediaAssetModel.findOneAndUpdate.mock.calls[0]![1]).toMatchObject({
            transcriptUrl: "https://res.example.com/t.txt",
            transcriptPublicId: "t",
            posterUrl: "https://res.example.com/video/upload/so_0/v1/x.jpg",
        })
    })

    it("fakes the transcript copy for an e2e user", async () => {
        isE2eUser.mockReturnValue(true)
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc({ type: "video" }))

        await service.copyMediaAssetToCloudinary(saved(), "e2e_user")

        expect(uploadMediaToCloudinary).not.toHaveBeenCalled()
        expect(MediaAssetModel.findOneAndUpdate.mock.calls[0]![1].transcriptUrl).toEqual(
            expect.any(String),
        )
        isE2eUser.mockReturnValue(false)
    })

    it("files an image asset under the image resource type with no poster", async () => {
        uploadMediaToCloudinary.mockResolvedValue(uploaded)
        MediaAssetModel.findOneAndUpdate.mockResolvedValue(doc({ type: "image" }))

        await service.copyMediaAssetToCloudinary(
            saved({ type: "image", transcriptUrl: undefined }),
            "user_1",
        )

        expect(uploadMediaToCloudinary.mock.calls[0]![2]).toBe("image")
        expect(MediaAssetModel.findOneAndUpdate.mock.calls[0]![1]).toMatchObject({
            resourceType: "image",
            posterUrl: undefined,
        })
    })
})

describe("videoPosterUrl", () => {
    it("inserts the first-frame transform and swaps the extension for jpg", () => {
        expect(service.videoPosterUrl("https://res.example.com/video/upload/v1/a/b.mp4")).toBe(
            "https://res.example.com/video/upload/so_0/v1/a/b.jpg",
        )
    })

    it("still appends jpg when the url has no extension or upload segment", () => {
        expect(service.videoPosterUrl("https://x.example/clip")).toBe("https://x.example/clip.jpg")
    })
})
