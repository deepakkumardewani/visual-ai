import type { MediaAssetDto } from '@visual-ai/shared';

import { modelLabelOf } from '@/components/Library/trackRow';

export const WIDESCREEN_RATIO = 16 / 9;

/** Renders round to codec-friendly sizes, so a label matches within this much of its ratio. */
const RATIO_TOLERANCE = 0.03;
const NAMED_RATIOS = [
  { label: '16:9', value: WIDESCREEN_RATIO },
  { label: '9:16', value: 9 / 16 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:4', value: 3 / 4 },
  { label: '1:1', value: 1 },
  { label: '3:2', value: 3 / 2 },
  { label: '2:3', value: 2 / 3 },
] as const;

/** The stage button and the "Draft ready" toast name the same step. */
export const FULL_RENDER_LABEL = 'Full render';

export function videoRatioOf(asset: MediaAssetDto): number | null {
  return asset.width && asset.height ? asset.width / asset.height : null;
}

function resolutionLabel(asset: MediaAssetDto): string {
  return asset.width && asset.height ? `${Math.min(asset.width, asset.height)}p` : '';
}

function ratioLabel(asset: MediaAssetDto): string {
  const ratio = videoRatioOf(asset);
  if (!ratio) return '';
  return NAMED_RATIOS.find(({ value }) => Math.abs(value - ratio) < RATIO_TOLERANCE)?.label ?? '';
}

export function joinMeta(parts: readonly (string | false | undefined)[]): string {
  return parts.filter(Boolean).join(' · ');
}

/** "P-Video · 720p": what a reel card has room for. */
export function reelMetaOf(asset: MediaAssetDto): string {
  return joinMeta([modelLabelOf(asset), resolutionLabel(asset)]);
}

/** "P-Video · 720p · 5s · 16:9 · draft"; anything the asset does not record is left out. */
export function stageMetaOf(asset: MediaAssetDto, isDraft: boolean): string {
  return joinMeta([
    modelLabelOf(asset),
    resolutionLabel(asset),
    asset.durationSec ? `${Math.round(asset.durationSec)}s` : '',
    ratioLabel(asset),
    isDraft && 'draft',
  ]);
}
