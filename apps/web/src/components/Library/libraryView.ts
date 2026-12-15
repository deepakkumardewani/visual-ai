import type { MediaAssetDto, MediaListSort } from '@visual-ai/shared';

import type { HistoryChipId } from '@/pages/utils';
import type { LibraryPreset } from '@/composables/useLibraryFilters';
import type { HistoryItem } from '@/stores/history';
import { getStoredImageUrl } from '@/utils/storedImageUrl';

export type LibraryViewState = 'loading' | 'error' | 'empty' | 'no-results' | 'list';

export const SORT_LABEL: Record<MediaListSort, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  title: 'Title A-Z',
  longest: 'Longest',
  favorites: 'Favorites first',
};

/** A studio preset pins one type; its empty copy and action are that type's. */
export const PRESET_CHIP: Record<Exclude<LibraryPreset, string[]>, HistoryChipId> = {
  all: 'all',
  image: 'images',
  video: 'videos',
  music: 'music',
  song: 'songs',
  speech: 'speech',
};

export function presetChipOf(preset: LibraryPreset): HistoryChipId | null {
  return Array.isArray(preset) ? null : PRESET_CHIP[preset];
}

/** Legacy image history becomes a print, so one grid draws every visual item. */
export function toVisualAsset(entry: HistoryItem): MediaAssetDto {
  if (entry.kind === 'media') return entry.item;
  const image = entry.item.images[0];
  return {
    id: entry.item._id ?? image?.name ?? entry.item.prompt,
    type: 'image',
    feature: entry.item.featureType,
    modelKey: entry.item.modelName ?? '',
    title: entry.item.prompt,
    url: getStoredImageUrl(image, entry.item.featureType),
    prompt: entry.item.prompt,
    creditsCharged: 0,
    saved: true,
    favorite: entry.item.isFavorite === true,
    createdAt: entry.item.createdAt ? new Date(entry.item.createdAt).toISOString() : undefined,
  };
}
