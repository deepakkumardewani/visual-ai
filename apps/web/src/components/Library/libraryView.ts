import type { MediaAssetDto, MediaListSort } from '@visual-ai/shared';

import type { HistoryChipId } from '@/pages/utils';
import { compareEntries, type LibraryPreset } from '@/composables/useLibraryFilters';
import { groupHistoryItems, type HistoryItem } from '@/stores/history';
import { relativeDay } from './trackRow';
import { getStoredImageUrl } from '@/utils/storedImageUrl';

/** `more-failed`: nothing to show yet, and the next page could not be loaded. */
export type LibraryViewState =
  | 'loading'
  | 'error'
  | 'more-failed'
  | 'empty'
  | 'no-results'
  | 'list';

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
    width: image?.width,
    height: image?.height,
    prompt: entry.item.prompt,
    creditsCharged: 0,
    saved: true,
    favorite: entry.item.isFavorite === true,
    createdAt: entry.item.createdAt ? new Date(entry.item.createdAt).toISOString() : undefined,
  };
}

/** One heading of the list with what it holds: a day in All, or the whole tab. */
export interface LibraryGroup {
  key: string;
  title: string;
  detail: string;
  visuals: MediaAssetDto[];
  audio: MediaAssetDto[];
}

const TAB_HEADING: Record<HistoryChipId, string> = {
  all: 'Everything',
  images: 'All images',
  videos: 'All videos',
  music: 'Music',
  songs: 'Songs',
  speech: 'Speech',
};

function toGroup(title: string, entries: readonly HistoryItem[]): LibraryGroup {
  const assets = entries.map(toVisualAsset);
  return {
    key: title,
    title,
    detail: '',
    visuals: assets.filter((asset) => asset.type !== 'audio'),
    audio: assets.filter((asset) => asset.type === 'audio'),
  };
}

function dayDetail({ visuals, audio }: LibraryGroup): string {
  const parts: string[] = [];
  if (visuals.length)
    parts.push(`${visuals.length} ${visuals.length === 1 ? 'visual' : 'visuals'}`);
  if (audio.length) parts.push(`${audio.length} audio`);
  return parts.join(' · ');
}

function dayTitle(fullDate: string, entries: readonly HistoryItem[]): string {
  const createdAt = entries[0]?.item.createdAt;
  return (createdAt && relativeDay(createdAt)) || fullDate;
}

/** Days only read well in time order, and only All mixes enough types to need them. */
export function isGroupedByDay(tab: HistoryChipId, sort: MediaListSort): boolean {
  return tab === 'all' && (sort === 'newest' || sort === 'oldest');
}

/** The full page's headings: days in All, one heading per type tab otherwise (R42, R44). */
export function libraryGroups(
  entries: readonly HistoryItem[],
  { tab, sort }: { tab: HistoryChipId; sort: MediaListSort },
): LibraryGroup[] {
  if (!isGroupedByDay(tab, sort)) {
    const group = toGroup(TAB_HEADING[tab], entries);
    const order =
      sort === 'favorites' ? 'favorites first' : `${SORT_LABEL[sort].toLowerCase()} first`;
    const detail = sort === 'title' ? 'title A-Z' : order;
    return [{ ...group, detail: `${entries.length.toLocaleString('en')} · ${detail}` }];
  }
  const days = groupHistoryItems(entries).map(({ title, data }) =>
    toGroup(
      dayTitle(title, data),
      sort === 'oldest' ? [...data].sort(compareEntries('oldest')) : data,
    ),
  );
  if (sort === 'oldest') days.reverse();
  return days.map((day) => ({ ...day, detail: dayDetail(day) }));
}

/** Studio panes: one list without a heading. */
export function flatGroup(entries: readonly HistoryItem[]): LibraryGroup {
  return toGroup('', entries);
}
