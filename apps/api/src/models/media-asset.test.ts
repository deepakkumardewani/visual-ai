import { describe, expect, it } from "vitest"

import { MEDIA_ASSET_TYPES, MEDIA_RESOURCE_TYPES, MediaAssetModel } from "./media-asset.js"

const validRow = {
    userId: "user_1",
    type: "audio",
    feature: "music",
    modelKey: "LYRIA_2",
    title: "calm piano",
    url: "https://res.example.com/a.mp3",
}

describe("MediaAssetModel schema", () => {
    it("registers the MediaAsset model", () => {
        expect(MediaAssetModel.modelName).toBe("MediaAsset")
    })

    it("defaults favorite to false, saved to true and resourceType to video", () => {
        const doc = new MediaAssetModel(validRow)

        expect(doc.favorite).toBe(false)
        expect(doc.saved).toBe(true)
        expect(doc.resourceType).toBe("video")
        expect(doc.validateSync()).toBeUndefined()
    })

    it("stores favorite as a boolean", () => {
        expect(new MediaAssetModel({ ...validRow, favorite: true }).favorite).toBe(true)
    })

    it.each(["userId", "type", "feature", "modelKey", "title", "url"])("requires %s", (field) => {
        const { [field]: _omitted, ...rest } = validRow as Record<string, unknown>

        expect(new MediaAssetModel(rest).validateSync()?.errors[field]).toBeDefined()
    })

    it("rejects a type outside the allowed list", () => {
        const error = new MediaAssetModel({ ...validRow, type: "document" }).validateSync()

        expect(error?.errors.type).toBeDefined()
        expect(MEDIA_ASSET_TYPES).toEqual(["audio", "video", "image"])
        expect(MEDIA_RESOURCE_TYPES).toEqual(["video", "image"])
    })

    it("indexes (userId, favorite desc, createdAt desc) for the favorites sort", () => {
        const indexes = MediaAssetModel.schema.indexes().map(([fields]) => fields)

        expect(indexes).toContainEqual({ userId: 1, favorite: -1, createdAt: -1 })
        expect(indexes).toContainEqual({ userId: 1, createdAt: -1 })
    })
})
