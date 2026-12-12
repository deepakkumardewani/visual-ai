import { FeatureType } from '@visual-ai/shared';

/** User-facing names for feature ids; badges and the Type filter both read from here. */
export const FEATURE_DISPLAY_NAMES: Record<string, string> = {
  [FeatureType.IMAGE]: 'Text to image',
  [FeatureType.UPSCALE]: 'Upscale',
  [FeatureType.COLORIZE]: 'Colorize',
  [FeatureType.REVIVE]: 'Revive',
  [FeatureType.REMOVE_BG]: 'Remove BG',
  [FeatureType.SONG]: 'Song',
  [FeatureType.MUSIC]: 'Music',
  [FeatureType.SPEECH]: 'Speech',
  [FeatureType.VIDEO]: 'Video',
  [FeatureType.WATERMARK_IMAGE]: 'Image watermark',
  [FeatureType.WATERMARK_VIDEO]: 'Video watermark',
  [FeatureType.AUTOCAPTION]: 'Autocaption',
  [FeatureType.SKETCH]: 'Sketch',
};

/** Mapped name, else the id with underscores as spaces and a leading capital. */
export function featureDisplayName(id: string): string {
  const known = FEATURE_DISPLAY_NAMES[id];
  if (known) return known;
  const spaced = id.replace(/_/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
