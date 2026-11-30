import { FEATURE_FLAG_KEYS } from "@visual-ai/shared"
import { describe, expect, it } from "vitest"

import { ASSET_FEATURE_FLAG, MEDIA_JOB_FLAG, UPLOAD_PURPOSE_FLAGS } from "./media-flags.js"

describe("media flag maps", () => {
    it("only reference registry flags", () => {
        const all = [
            ...Object.values(MEDIA_JOB_FLAG),
            ...Object.values(ASSET_FEATURE_FLAG),
            ...Object.values(UPLOAD_PURPOSE_FLAGS).flat(),
        ]
        for (const key of all) expect(FEATURE_FLAG_KEYS).toContain(key)
    })

    it("gates every media job kind", () => {
        expect(MEDIA_JOB_FLAG.autocaption).toBe("autocaption")
        expect(MEDIA_JOB_FLAG["voice-clone"]).toBe("speech")
    })
})
