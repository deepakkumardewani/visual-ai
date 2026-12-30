import { reactive } from 'vue';

import { MODEL_REGISTRY, type MediaAssetDto, type ModelKey } from '@visual-ai/shared';

import type { PlayerTrack } from '@/stores/player';

import { coverSeedOf, type CoverKind } from '@/utils/coverArt';

import { DAY_MS } from './trackDetail';

/** When this tab started; only assets made after it count as new arrivals (AC4). */
export const SESSION_STARTED_AT = Date.now();
/** Server and browser clocks drift; this slack keeps an asset made seconds ago counted as new. */
export const CLOCK_SKEW_MS = 5000;
/** Every asset id a row or print has already rendered, so filtering or revisiting never replays. */
export const renderedAssetIds = new Set<string>();

/**
 * True exactly once per asset made during this session: the first time any list renders it.
 * Module scope, so it survives remounts from tab changes, filters and route revisits.
 */
export function claimArrival(id: string, createdAt?: string | Date): boolean {
  if (renderedAssetIds.has(id)) return false;
  renderedAssetIds.add(id);
  if (!createdAt) return false;
  return new Date(createdAt).getTime() >= SESSION_STARTED_AT - CLOCK_SKEW_MS;
}

/** Audio ids whose file failed to load; shared so every list showing the track shows the error. */
export const failedAudioIds = reactive(new Set<string>());

export const COVER_KIND_BY_FEATURE: Record<string, CoverKind> = {
  song: 'song',
  music: 'music',
  speech: 'speech',
};
export const TYPE_LABEL: Record<CoverKind, string> = {
  song: 'Song',
  music: 'Music',
  speech: 'Speech',
};

export function coverKindOf(asset: MediaAssetDto): CoverKind {
  return COVER_KIND_BY_FEATURE[asset.feature] ?? 'music';
}

/** Cover seed source: asset id plus prompt, never the title, so a rename keeps the sleeve (R80). */
export function coverTrackOf(asset: MediaAssetDto): { id: string; prompt: string } {
  return { id: asset.id, prompt: asset.prompt ?? '' };
}

/** Unknown keys (retired models) fall back to the raw key instead of throwing for one bad row. */
export function modelLabelOf(asset: MediaAssetDto): string {
  const definition: { label: string } | undefined = MODEL_REGISTRY[asset.modelKey as ModelKey];
  return definition?.label ?? asset.modelKey;
}

/**
 * The one builder for a library track in the player (R84, R98): same title, the same procedural
 * sleeve as the row (seed and kind, never a poster) and "<Type> · <Model>" as the player's subline.
 */
export function toPlayerTrack(asset: MediaAssetDto): PlayerTrack {
  const kind = coverKindOf(asset);
  return {
    id: asset.id,
    title: asset.title,
    src: asset.url,
    artist: `${TYPE_LABEL[kind]} · ${modelLabelOf(asset)}`,
    coverSeed: coverSeedOf(coverTrackOf(asset)),
    coverKind: kind,
  };
}

/** Motion M17: a deleted item fades and shrinks before it leaves; instant under reduced motion. */
export const LEAVING_CLASS =
  'tw-pointer-events-none !tw-scale-[0.96] !tw-opacity-0 !tw-transition-[transform,opacity] !tw-duration-studio-base !tw-ease-studio-out-expo motion-reduce:!tw-transition-none';

/** Column template shared with the list header so labels line up with the cells. */
export const TRACK_ROW_COLUMNS_CLASS =
  'tw-grid-cols-[3rem_minmax(0,1fr)_2.5rem_2.125rem_2.125rem] tw-gap-2.5 tw-px-1 md:tw-grid-cols-[2.125rem_3rem_minmax(0,1.5fr)_minmax(8.75rem,1fr)_3.25rem_10.5rem_5.75rem_2.125rem_2.125rem] md:tw-gap-3.5 md:tw-px-2.5';
export const COMPACT_COLUMNS_CLASS =
  'tw-grid-cols-[2.5rem_minmax(0,1fr)_2.5rem_2.125rem] tw-gap-3 tw-px-1 md:tw-grid-cols-[2.5rem_minmax(0,1.3fr)_minmax(7.5rem,1fr)_2.75rem_2.125rem_2.125rem] md:tw-gap-3.5 md:tw-px-2';

/** "Today" or "Yesterday" by calendar day, or null for anything older. */
export function relativeDay(createdAt: string | Date): 'Today' | 'Yesterday' | null {
  const today = new Date().setHours(0, 0, 0, 0);
  // Rounded, because a daylight-saving change makes a calendar day 23 or 25 hours long.
  const days = Math.round((today - new Date(createdAt).setHours(0, 0, 0, 0)) / DAY_MS);
  if (days <= 0) return 'Today';
  return days === 1 ? 'Yesterday' : null;
}
