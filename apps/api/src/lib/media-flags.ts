import type { FeatureFlagKey } from "@visual-ai/shared"

import type { MediaJobKind } from "../queue/generation-queue.js"
import type { UploadPurpose } from "./media-upload.js"

/** The flag that gates each queued media job kind. */
export const MEDIA_JOB_FLAG: Record<MediaJobKind, FeatureFlagKey> = {
    song: "song",
    music: "music",
    speech: "speech",
    video: "video",
    "image-watermark": "image-watermark",
    "video-watermark": "video-watermark",
    autocaption: "autocaption",
    "voice-clone": "speech",
}

/** An upload is allowed while any surface that uses its purpose is ON. */
export const UPLOAD_PURPOSE_FLAGS: Record<UploadPurpose, readonly FeatureFlagKey[]> = {
    "voice-sample": ["speech"],
    "video-audio": ["video"],
    "video-image": ["video"],
    "tool-image": ["image-watermark"],
    "tool-video": ["video-watermark", "autocaption"],
}

/** Stored asset `feature` (FeatureType value) -> the flag that exposes it in the library. */
export const ASSET_FEATURE_FLAG: Record<string, FeatureFlagKey> = {
    song: "song",
    music: "music",
    speech: "speech",
    video: "video",
    watermark_image: "image-watermark",
    watermark_video: "video-watermark",
    autocaption: "autocaption",
}
