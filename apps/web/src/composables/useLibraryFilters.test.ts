import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';

import {
  compareEntries,
  DEFAULT_LIBRARY_SORT,
  entryTitle,
  isEntryFavorite,
  LIBRARY_SEARCH_DEBOUNCE_MS,
  parseLibraryQuery,
  sortsForTab,
  useLibraryFilters,
} from '@/composables/useLibraryFilters';
import type { HistoryItem } from '@/stores/history';
import type { IImageObject } from '@/types';

vi.mock('@/utils/logger', () => ({
  createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
}));

const SORT_KEY = 'visual-ai-library-sort';

function media(id: string, overrides: Partial<MediaAssetDto> = {}): HistoryItem {
  return {
    kind: 'media',
    item: {
      id,
      type: 'audio',
      feature: FeatureType.MUSIC,
      modelKey: 'MINIMAX_MUSIC_26',
      title: `Title ${id}`,
      url: `https://cdn.test/${id}.mp3`,
      creditsCharged: 1,
      saved: true,
      ...overrides,
    } as MediaAssetDto,
  };
}

function image(id: string, overrides: Partial<IImageObject> = {}): HistoryItem {
  return {
    kind: 'image',
    item: { _id: id, prompt: `prompt ${id}`, featureType: FeatureType.IMAGE, ...overrides },
  } as unknown as HistoryItem;
}

const ids = (entries: readonly HistoryItem[]) =>
  entries.map((entry) => (entry.kind === 'image' ? entry.item._id : entry.item.id));

describe('parseLibraryQuery', () => {
  it('keeps known tab, search and sort', () => {
    expect(parseLibraryQuery({ tab: 'songs', q: 'rain', sort: 'oldest' })).toEqual({
      tab: 'songs',
      q: 'rain',
      sort: 'oldest',
    });
  });

  it('falls back to defaults for unknown or missing values', () => {
    expect(parseLibraryQuery({ tab: 'tools', q: undefined, sort: 'random' })).toEqual({
      tab: 'all',
      q: '',
      sort: null,
    });
    expect(parseLibraryQuery({})).toEqual({ tab: 'all', q: '', sort: null });
  });
});

describe('sortsForTab', () => {
  it('offers longest only on timed tabs', () => {
    expect(sortsForTab('songs')).toContain('longest');
    expect(sortsForTab('videos')).toContain('longest');
    expect(sortsForTab('all')).toEqual(['newest', 'oldest', 'title', 'favorites']);
    expect(sortsForTab('images')).not.toContain('longest');
  });
});

describe('entry helpers', () => {
  it('uses the prompt as the image title and the title for media', () => {
    expect(entryTitle(image('i1'))).toBe('prompt i1');
    expect(entryTitle(media('m1'))).toBe('Title m1');
  });

  it('reads favorites from either kind of entry', () => {
    expect(isEntryFavorite(image('i1', { isFavorite: true }))).toBe(true);
    expect(isEntryFavorite(image('i2'))).toBe(false);
    expect(isEntryFavorite(media('m1', { favorite: true }))).toBe(true);
    expect(isEntryFavorite(media('m2'))).toBe(false);
  });
});

describe('compareEntries', () => {
  const a = media('a', { title: 'Bravo', createdAt: '2026-01-01T00:00:00Z', durationSec: 10 });
  const b = media('b', { title: 'Alpha', createdAt: '2026-03-01T00:00:00Z', durationSec: 30 });
  const c = media('c', { title: 'Charlie', createdAt: '2026-02-01T00:00:00Z', durationSec: 30 });
  const undated = image('z');

  it('sorts newest and oldest, treating a missing date as the epoch', () => {
    expect(ids([a, b, c, undated].sort(compareEntries('newest')))).toEqual(['b', 'c', 'a', 'z']);
    expect(ids([a, b, c, undated].sort(compareEntries('oldest')))).toEqual(['z', 'a', 'c', 'b']);
  });

  it('sorts by title', () => {
    expect(ids([a, b, c].sort(compareEntries('title')))).toEqual(['b', 'a', 'c']);
  });

  it('sorts longest first, ties newest first, images count as zero', () => {
    expect(ids([a, undated, c, b].sort(compareEntries('longest')))).toEqual(['b', 'c', 'a', 'z']);
  });

  it('sorts favorites first, ties newest first', () => {
    const fa = media('fa', { favorite: true, createdAt: '2026-01-01T00:00:00Z' });
    const fb = image('fb', { isFavorite: true, createdAt: '2026-05-01T00:00:00Z' } as never);
    expect(ids([a, fa, b, fb].sort(compareEntries('favorites')))).toEqual(['fb', 'fa', 'b', 'a']);
  });
});

describe('useLibraryFilters', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const song = media('s1', {
    feature: FeatureType.SONG,
    title: 'Night Drive',
    prompt: 'synthwave',
    lyrics: 'Neon in the Rain',
    createdAt: '2026-01-01T00:00:00Z',
    durationSec: 100,
    favorite: true,
  });
  const music = media('m1', {
    title: 'Calm',
    prompt: 'piano',
    createdAt: '2026-02-01T00:00:00Z',
    durationSec: 50,
  });
  const speech = media('p1', {
    feature: FeatureType.SPEECH,
    title: 'Hello',
    createdAt: '2026-03-01T00:00:00Z',
  });
  const photo = image('i1', { prompt: 'a red fox', createdAt: new Date('2026-04-01T00:00:00Z') });
  const all = [song, music, speech, photo];

  function setup(options: Parameters<typeof useLibraryFilters>[0]) {
    return useLibraryFilters(options);
  }

  it('lists everything newest first by default with per-tab counts', () => {
    const f = setup({ entries: ref(all) });

    expect(ids(f.visibleEntries.value)).toEqual(['i1', 'p1', 'm1', 's1']);
    expect(f.sort.value).toBe(DEFAULT_LIBRARY_SORT);
    expect(f.showTabs.value).toBe(true);
    expect(Object.fromEntries(f.tabs.value.map((t) => [t.id, t.count]))).toEqual({
      all: 4,
      images: 1,
      videos: 0,
      music: 1,
      songs: 1,
      speech: 1,
    });
  });

  it('starts on the tab and sort from the deep link', () => {
    const f = setup({ entries: ref(all), initialQuery: { tab: 'songs', sort: 'oldest', q: '' } });
    expect(f.tab.value).toBe('songs');
    expect(f.sort.value).toBe('oldest');
    expect(ids(f.visibleEntries.value)).toEqual(['s1']);
  });

  it('switches tabs with setTab', () => {
    const f = setup({ entries: ref(all) });
    f.setTab('images');
    expect(ids(f.visibleEntries.value)).toEqual(['i1']);
  });

  it('pins the tab to all and hides tabs for a studio preset', () => {
    const f = setup({
      entries: ref(all),
      preset: 'song',
      initialQuery: { tab: 'images' },
    });
    expect(f.showTabs.value).toBe(false);
    expect(f.tab.value).toBe('all');
    expect(ids(f.visibleEntries.value)).toEqual(['s1']);
  });

  it('supports image and feature-list presets', () => {
    expect(ids(setup({ entries: ref(all), preset: 'image' }).visibleEntries.value)).toEqual(['i1']);
    expect(
      ids(
        setup({ entries: ref(all), preset: [FeatureType.MUSIC, FeatureType.SPEECH] }).visibleEntries
          .value,
      ),
    ).toEqual(['p1', 'm1']);
  });

  it('debounces search and matches title, prompt and lyrics case-insensitively', async () => {
    const f = setup({ entries: ref(all) });

    f.search.value = '  NEON ';
    await nextTick();
    expect(ids(f.visibleEntries.value)).toHaveLength(4);

    vi.advanceTimersByTime(LIBRARY_SEARCH_DEBOUNCE_MS);
    await nextTick();
    expect(ids(f.visibleEntries.value)).toEqual(['s1']);

    f.search.value = 'red fox';
    await nextTick();
    vi.advanceTimersByTime(LIBRARY_SEARCH_DEBOUNCE_MS);
    await nextTick();
    expect(ids(f.visibleEntries.value)).toEqual(['i1']);

    f.search.value = 'piano';
    await nextTick();
    vi.advanceTimersByTime(LIBRARY_SEARCH_DEBOUNCE_MS);
    await nextTick();
    expect(ids(f.visibleEntries.value)).toEqual(['m1']);
  });

  it('seeds the search from the deep link', () => {
    const f = setup({ entries: ref(all), initialQuery: { q: 'hello' } });
    expect(f.search.value).toBe('hello');
    expect(ids(f.visibleEntries.value)).toEqual(['p1']);
  });

  it('filters to favorites only', () => {
    const f = setup({ entries: ref(all) });
    f.favoritesOnly.value = true;
    expect(ids(f.visibleEntries.value)).toEqual(['s1']);
  });

  it('persists the chosen sort and restores it next time', () => {
    const f = setup({ entries: ref(all) });
    f.setSort('title');
    expect(sessionStorage.getItem(SORT_KEY)).toBe('title');
    expect(ids(f.visibleEntries.value)).toEqual(
      ['i1', 'p1', 'm1', 's1'].sort((x, y) => {
        const t = { i1: 'a red fox', p1: 'Hello', m1: 'Calm', s1: 'Night Drive' } as Record<
          string,
          string
        >;
        return t[x].localeCompare(t[y]);
      }),
    );

    expect(setup({ entries: ref(all) }).sort.value).toBe('title');
  });

  it('prefers the deep-link sort over the stored one and ignores a stored junk value', () => {
    sessionStorage.setItem(SORT_KEY, 'title');
    expect(setup({ entries: ref(all), initialQuery: { sort: 'oldest' } }).sort.value).toBe(
      'oldest',
    );

    sessionStorage.setItem(SORT_KEY, 'bogus');
    expect(setup({ entries: ref(all) }).sort.value).toBe('newest');
  });

  it('falls back to newest when longest is chosen on a tab without durations', () => {
    const f = setup({ entries: ref(all) });
    f.setSort('longest');
    expect(f.sort.value).toBe('newest');
    expect(f.availableSorts.value).not.toContain('longest');

    f.setTab('songs');
    expect(f.sort.value).toBe('longest');
    expect(f.availableSorts.value).toContain('longest');
  });

  it('survives unavailable session storage', () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });

    try {
      const f = setup({ entries: ref(all) });
      expect(f.sort.value).toBe('newest');
      f.setSort('oldest');
      expect(f.sort.value).toBe('oldest');
    } finally {
      getSpy.mockRestore();
      setSpy.mockRestore();
    }
  });

  it('toggles selection and clears it on tab change', () => {
    const f = setup({ entries: ref(all) });

    f.toggleSelected(song);
    f.toggleSelected(photo);
    expect([...f.selectedIds.value].sort()).toEqual(['i1', 's1']);

    f.toggleSelected(song);
    expect([...f.selectedIds.value]).toEqual(['i1']);

    f.setTab('songs');
    expect(f.selectedIds.value.size).toBe(0);
  });

  it('clearSelection empties the selection', () => {
    const f = setup({ entries: ref(all) });
    f.toggleSelected(music);
    expect(f.selectedIds.value.size).toBe(1);
    f.clearSelection();
    expect(f.selectedIds.value.size).toBe(0);
  });

  it('reacts to entries changing', () => {
    const entries = ref<readonly HistoryItem[]>([photo]);
    const f = setup({ entries });
    expect(ids(f.visibleEntries.value)).toEqual(['i1']);
    entries.value = [photo, song];
    expect(ids(f.visibleEntries.value)).toEqual(['i1', 's1']);
  });
});
