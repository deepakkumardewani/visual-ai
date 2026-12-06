import { FeatureType } from '@/types';

/** Image-to-image tools that share the transform job pipeline. */
export type TransformFeature =
  | FeatureType.UPSCALE
  | FeatureType.COLORIZE
  | FeatureType.REMOVE_BG
  | FeatureType.REVIVE;

export const TRANSFORM_FEATURES: readonly TransformFeature[] = [
  FeatureType.UPSCALE,
  FeatureType.COLORIZE,
  FeatureType.REMOVE_BG,
  FeatureType.REVIVE,
];

export const TRANSFORM_ENDPOINTS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: '/generate/upscale/image',
  [FeatureType.COLORIZE]: '/generate/colorize/image',
  [FeatureType.REMOVE_BG]: '/generate/remove-bg/image',
  [FeatureType.REVIVE]: '/generate/revive/image',
};

/** Telemetry signal sent when each transform starts. */
export const TRANSFORM_SIGNALS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: 'upscale_image',
  [FeatureType.COLORIZE]: 'colorize_image',
  [FeatureType.REMOVE_BG]: 'remove_bg_image',
  [FeatureType.REVIVE]: 'revive_image',
};

/** Pending-card caption while the job runs. */
export const TRANSFORM_PENDING_LABELS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: 'Upscaling',
  [FeatureType.COLORIZE]: 'Colorizing',
  [FeatureType.REMOVE_BG]: 'Removing background',
  [FeatureType.REVIVE]: 'Restoring photo',
};

const TRANSFORM_RESULT_LABELS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: 'Upscaled',
  [FeatureType.COLORIZE]: 'Colorized',
  [FeatureType.REMOVE_BG]: 'Background removed',
  [FeatureType.REVIVE]: 'Restored',
};

/** Scale the sidebar and chain actions use unless the user picks another. */
export const DEFAULT_UPSCALE_SCALE = 2;

export function isTransformFeature(
  feature: string | undefined | null,
): feature is TransformFeature {
  return TRANSFORM_FEATURES.includes(feature as TransformFeature);
}

/** "Upscaled 4×" when the scale is known (fresh results), otherwise the plain tool label. */
export function transformResultLabel(feature: TransformFeature, scale?: number): string {
  const label = TRANSFORM_RESULT_LABELS[feature];
  if (feature === FeatureType.UPSCALE && scale) return `${label} ${scale}×`;
  return label;
}

/** localStorage flag that survives a reload while a job is in flight. */
export function inProgressStorageKey(feature: TransformFeature): string {
  return `${feature}InProgress`;
}

export function jobIdStorageKey(feature: TransformFeature): string {
  return `${feature}JobId`;
}

export function progressUrlForJob(jobId: string): string {
  return `${import.meta.env.VITE_API_BASEPATH}/progress?jobId=${jobId}`;
}
