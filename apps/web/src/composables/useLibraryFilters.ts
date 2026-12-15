import { MEDIA_LIST_SORTS, type MediaListSort } from '@visual-ai/shared';
import { refDebounced } from '@vueuse/core';
import { computed, ref, watch, type Ref } from 'vue';

import { getHistoryItemFeature, getHistoryItemId, type HistoryItem } from '@/stores/history';
import {
  HISTORY_CHIPS,
  isHistoryChipId,
  matchesChip,
  TIMED_CHIP_IDS,
  type HistoryChipId,
} from '@/pages/utils';
import { createLogger } from '@/utils/logger';

const log = createLogger('libraryFilters');

export const LIBRARY_SEARCH_DEBOUNCE_MS = 250;
export const DEFAULT_LIBRARY_TAB: HistoryChipId = 'all';
export const DEFAULT_LIBRARY_SORT: MediaListSort = 'newest';
const SORT_STORAGE_KEY = 'visual-ai-library-sort';

/** A studio's pre-filter: one feature, `image` for every image, or an explicit feature list. */
export type LibraryPreset = 'all' | 'image' | 'video' | 'music' | 'song' | 'speech' | string[];

export interface LibraryQuery {
  tab?: string;
  q?: string;
  sort?: string;
}

export interface LibraryFiltersOptions {
  entries: Ref<readonly HistoryItem[]>;
  preset?: LibraryPreset;
  /** Parsed from the URL (R53); unknown values fall back to the defaults. */
  initialQuery?: LibraryQuery;
}

function isMediaListSort(value: unknown): value is MediaListSort {
  return (MEDIA_LIST_SORTS as readonly unknown[]).includes(value);
}

/** Tab, search and sort from a deep link; anything unknown quietly becomes the default. */
export function parseLibraryQuery(query: LibraryQuery): {
  tab: HistoryChipId;
  q: string;
  sort: MediaListSort | null;
} {
  return {
    tab: isHistoryChipId(query.tab) ? query.tab : DEFAULT_LIBRARY_TAB,
    q: typeof query.q === 'string' ? query.q : '',
    sort: isMediaListSort(query.sort) ? query.sort : null,
  };
}

/** Sort choices for a tab; "longest" only makes sense where items have a duration. */
export function sortsForTab(tab: HistoryChipId): readonly MediaListSort[] {
  const timed = TIMED_CHIP_IDS.includes(tab);
  return MEDIA_LIST_SORTS.filter((sort) => sort !== 'longest' || timed);
}

function readStoredSort(): MediaListSort | null {
  try {
    const stored = sessionStorage.getItem(SORT_STORAGE_KEY);
    return isMediaListSort(stored) ? stored : null;
  } catch (error) {
    log.warn('sort read failed', { error });
    return null;
  }
}

function storeSort(sort: MediaListSort) {
  try {
    sessionStorage.setItem(SORT_STORAGE_KEY, sort);
  } catch (error) {
    log.warn('sort write failed', { error });
  }
}

/** Images have no title, so their prompt stands in (R44). */
export function entryTitle(entry: HistoryItem): string {
  return entry.kind === 'image' ? entry.item.prompt : entry.item.title;
}

function entryTime(entry: HistoryItem): number {
  const createdAt = entry.item.createdAt;
  return createdAt ? new Date(createdAt).getTime() : 0;
}

function entryDuration(entry: HistoryItem): number {
  return entry.kind === 'media' ? (entry.item.durationSec ?? 0) : 0;
}

export function isEntryFavorite(entry: HistoryItem): boolean {
  return entry.kind === 'image' ? entry.item.isFavorite === true : entry.item.favorite === true;
}

const newestFirst = (a: HistoryItem, b: HistoryItem) => entryTime(b) - entryTime(a);

const SORT_COMPARATORS: Record<MediaListSort, (a: HistoryItem, b: HistoryItem) => number> = {
  newest: newestFirst,
  oldest: (a, b) => entryTime(a) - entryTime(b),
  title: (a, b) => entryTitle(a).localeCompare(entryTitle(b)),
  longest: (a, b) => entryDuration(b) - entryDuration(a) || newestFirst(a, b),
  favorites: (a, b) => Number(isEntryFavorite(b)) - Number(isEntryFavorite(a)) || newestFirst(a, b),
};

/** The one comparator used by every tab, including the merged All list. */
export function compareEntries(sort: MediaListSort) {
  return SORT_COMPARATORS[sort];
}

function matchesPreset(preset: LibraryPreset, entry: HistoryItem): boolean {
  if (preset === 'all') return true;
  if (preset === 'image') return matchesChip('images', entry);
  const feature = getHistoryItemFeature(entry);
  return Array.isArray(preset) ? preset.includes(feature) : feature === preset;
}

/** Title and prompt always; lyrics only exist on songs. */
function matchesSearch(entry: HistoryItem, needle: string): boolean {
  if (!needle) return true;
  const fields =
    entry.kind === 'image'
      ? [entry.item.prompt]
      : [entry.item.title, entry.item.prompt, entry.item.lyrics];
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

/**
 * State and derivations for the Library pane: tab, debounced search, sort, favorites filter and
 * selection. URL syncing stays with the view (router.replace), fed by `parseLibraryQuery`.
 */
export function useLibraryFilters(options: LibraryFiltersOptions) {
  const preset = options.preset ?? 'all';
  const initial = parseLibraryQuery(options.initialQuery ?? {});

  const tab = ref<HistoryChipId>(preset === 'all' ? initial.tab : DEFAULT_LIBRARY_TAB);
  const search = ref(initial.q);
  const debouncedSearch = refDebounced(search, LIBRARY_SEARCH_DEBOUNCE_MS);
  const sortChoice = ref<MediaListSort>(initial.sort ?? readStoredSort() ?? DEFAULT_LIBRARY_SORT);
  const favoritesOnly = ref(false);
  const selectedIds = ref<ReadonlySet<string>>(new Set());

  /** Studio presets pin the type, so their tab bar is hidden (R4). */
  const showTabs = computed(() => preset === 'all');
  const sort = computed<MediaListSort>(() =>
    sortsForTab(tab.value).includes(sortChoice.value) ? sortChoice.value : DEFAULT_LIBRARY_SORT,
  );
  const availableSorts = computed(() => sortsForTab(tab.value));

  const presetEntries = computed(() =>
    options.entries.value.filter((entry) => matchesPreset(preset, entry)),
  );
  const tabs = computed(() =>
    HISTORY_CHIPS.map((chip) => ({
      ...chip,
      count: presetEntries.value.filter((entry) => matchesChip(chip.id, entry)).length,
    })),
  );

  const visibleEntries = computed(() => {
    const needle = debouncedSearch.value.trim().toLowerCase();
    return presetEntries.value
      .filter(
        (entry) =>
          matchesChip(tab.value, entry) &&
          matchesSearch(entry, needle) &&
          (!favoritesOnly.value || isEntryFavorite(entry)),
      )
      .sort(compareEntries(sort.value));
  });

  function setSort(next: MediaListSort) {
    sortChoice.value = next;
    storeSort(next);
  }

  function setTab(next: HistoryChipId) {
    tab.value = next;
  }

  function clearSelection() {
    selectedIds.value = new Set();
  }

  function toggleSelected(entry: HistoryItem) {
    const id = getHistoryItemId(entry);
    const next = new Set(selectedIds.value);
    if (!next.delete(id)) next.add(id);
    selectedIds.value = next;
  }

  /** Selection follows the visible list: a tab change clears it (R47). */
  watch(tab, clearSelection, { flush: 'sync' });

  return {
    tab,
    tabs,
    showTabs,
    search,
    debouncedSearch,
    sort,
    availableSorts,
    favoritesOnly,
    visibleEntries,
    selectedIds,
    setTab,
    setSort,
    toggleSelected,
    clearSelection,
  };
}
