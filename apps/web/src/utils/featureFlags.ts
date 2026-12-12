import {
  FEATURE_FLAGS,
  FeatureType,
  type FeatureFlagKey,
  type MediaModelKey,
} from '@visual-ai/shared';

type FlagLookup = (key: FeatureFlagKey) => boolean;

/** Generation feature (history/asset `feature`) that belongs to a flagged surface. */
const FLAG_BY_FEATURE: Readonly<Record<string, FeatureFlagKey>> = {
  [FeatureType.SONG]: 'song',
  [FeatureType.MUSIC]: 'music',
  [FeatureType.SPEECH]: 'speech',
  [FeatureType.VIDEO]: 'video',
  [FeatureType.WATERMARK_IMAGE]: 'image-watermark',
  [FeatureType.WATERMARK_VIDEO]: 'video-watermark',
  [FeatureType.AUTOCAPTION]: 'autocaption',
  [FeatureType.SKETCH]: 'sketch',
};

/** Unflagged features (image, upscale, ...) are always shown. */
export function isFeatureEnabled(feature: string, isEnabled: FlagLookup): boolean {
  // Own keys only, so an inherited name such as "constructor" is never mistaken for a flag.
  if (!Object.hasOwn(FLAG_BY_FEATURE, feature)) return true;
  return isEnabled(FLAG_BY_FEATURE[feature]);
}

/** Tool models listed on the pricing page; the song/music/speech/video models are gated by kind. */
const FLAG_BY_TOOL_MODEL: Readonly<Partial<Record<MediaModelKey, FeatureFlagKey>>> = {
  IMAGE_WATERMARK: 'image-watermark',
  VIDEO_WATERMARK: 'video-watermark',
  AUTOCAPTION: 'autocaption',
};

export function isToolModelEnabled(key: MediaModelKey, isEnabled: FlagLookup): boolean {
  const flag = FLAG_BY_TOOL_MODEL[key];
  return flag === undefined || isEnabled(flag);
}

const STUDIO_FLAG_KEYS: readonly FeatureFlagKey[] = FEATURE_FLAGS.filter(
  (flag) => flag.group === 'studio',
).map((flag) => flag.key);

/** True when at least one studio surface (song, music, speech, video) is switched on. */
export function isAnyStudioEnabled(isEnabled: FlagLookup): boolean {
  return STUDIO_FLAG_KEYS.some((key) => isEnabled(key));
}
