import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import { useFetch } from '@/composables/useFetch';
import {
  canRenameEntry,
  getHistoryItemFeature,
  HISTORY_CHIPS,
  matchesChip,
  getHistoryItemId,
  groupHistoryItems,
  mergeHistoryItems,
  useHistoryStore,
  type HistoryItem,
} from '@/stores/history';
import { useAppStore } from '@/stores/app';
import { useUserStore } from '@/stores/user';
import type { IImageObject } from '@/types';
import { FeatureType, HISTORY_CAP, PLAN, type MediaAssetDto } from '@visual-ai/shared';

vi.mock('@/composables/useFetch', () => ({ useFetch: vi.fn() }));
vi.mock('@/stores/app', () => ({ useAppStore: vi.fn() }));
vi.mock('@/utils/logger', () => ({
  createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }),
}));

describe('useHistoryStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('has correct initial state', () => {
    const store = useHistoryStore();
    expect(store.selectedSize).toBe('medium');
    expect(store.searchQuery).toBe('');
    expect(store.selectedFeatureTypes).toEqual([]);
    expect(store.isBulkDeleting).toBe(false);
    expect(store.isBulkFavoriting).toBe(false);
    expect(store.isBulkDownloading).toBe(false);
  });

  it('updates filter and bulk-action flags', () => {
    const store = useHistoryStore();
    store.selectedSize = 'large';
    store.searchQuery = 'sunset';
    store.selectedFeatureTypes = ['image', 'upscale'];
    store.isBulkDeleting = true;
    store.isBulkFavoriting = true;
    store.isBulkDownloading = true;

    expect(store.selectedSize).toBe('large');
    expect(store.searchQuery).toBe('sunset');
    expect(store.selectedFeatureTypes).toEqual(['image', 'upscale']);
    expect(store.isBulkDeleting).toBe(true);
    expect(store.isBulkFavoriting).toBe(true);
    expect(store.isBulkDownloading).toBe(true);
  });

  describe('historyFullLevel', () => {
    const fill = (count: number) => {
      useUserStore().history = Array.from(
        { length: count },
        (_, i) => ({ _id: String(i) }) as IImageObject,
      );
    };

    it('is none until the user sync finishes', () => {
      const user = useUserStore();
      fill(HISTORY_CAP[PLAN.FREE]);
      expect(useHistoryStore().historyFullLevel).toBe('none');
      user.isReady = true;
      expect(useHistoryStore().historyFullLevel).toBe('full');
    });

    it('does not count unsaved entries without an _id', () => {
      useUserStore().isReady = true;
      fill(HISTORY_CAP[PLAN.FREE] - 1);
      useUserStore().history.unshift({} as IImageObject);
      const store = useHistoryStore();
      expect(store.savedCount).toBe(HISTORY_CAP[PLAN.FREE] - 1);
      expect(store.historyFullLevel).toBe('near');
    });

    it('follows the plan cap', () => {
      const user = useUserStore();
      user.isReady = true;
      fill(HISTORY_CAP[PLAN.FREE]);
      const store = useHistoryStore();
      expect(store.historyCap).toBe(HISTORY_CAP[PLAN.FREE]);
      user.plan = PLAN.PRO;
      expect(store.historyCap).toBe(HISTORY_CAP[PLAN.PRO]);
      expect(store.historyFullLevel).toBe('none');
    });

    it('re-evaluates when images are deleted', () => {
      useUserStore().isReady = true;
      const store = useHistoryStore();
      fill(100);
      expect(store.historyFullLevel).toBe('full');
      useUserStore().history.splice(90);
      expect(store.historyFullLevel).toBe('near');
      useUserStore().history.splice(50);
      expect(store.historyFullLevel).toBe('none');
    });
  });
});

const asset = (id: string, feature: FeatureType, createdAt?: string): MediaAssetDto => ({
  id,
  type: 'audio',
  feature,
  modelKey: 'MINIMAX_MUSIC_26',
  title: `Asset ${id}`,
  url: `https://cdn.test/${id}.mp3`,
  creditsCharged: 1,
  saved: true,
  createdAt,
});

const image = (id: string, createdAt?: string) =>
  ({ _id: id, featureType: FeatureType.IMAGE, createdAt }) as IImageObject;

describe('history item helpers', () => {
  it('reads id and feature from either kind of entry', () => {
    const img: HistoryItem = { kind: 'image', item: image('img-1') };
    const med: HistoryItem = { kind: 'media', item: asset('med-1', FeatureType.SONG) };

    expect(getHistoryItemId(img)).toBe('img-1');
    expect(getHistoryItemId(med)).toBe('med-1');
    expect(getHistoryItemFeature(img)).toBe(FeatureType.IMAGE);
    expect(getHistoryItemFeature(med)).toBe(FeatureType.SONG);
  });

  it('falls back to an empty id for an unsaved image', () => {
    expect(getHistoryItemId({ kind: 'image', item: {} as IImageObject })).toBe('');
  });

  it('merges images and media newest first, with undated entries last', () => {
    const merged = mergeHistoryItems(
      [image('old', '2025-01-01T10:00:00Z'), image('undated')],
      [asset('new', FeatureType.MUSIC, '2025-03-01T10:00:00Z')],
    );
    expect(merged.map(getHistoryItemId)).toEqual(['new', 'old', 'undated']);
  });

  it('returns an empty list when both sources are empty', () => {
    expect(mergeHistoryItems([], [])).toEqual([]);
  });

  describe('groupHistoryItems', () => {
    it("lists a newer version directly after its original, in the original's date group", () => {
      const original: HistoryItem = {
        kind: 'media',
        item: asset('orig', FeatureType.SONG, new Date(2025, 0, 10, 12).toISOString()),
      };
      const other: HistoryItem = {
        kind: 'media',
        item: asset('other', FeatureType.SONG, new Date(2025, 0, 10, 9).toISOString()),
      };
      const version: HistoryItem = {
        kind: 'media',
        item: {
          ...asset('ver', FeatureType.SONG, new Date(2025, 0, 15, 12).toISOString()),
          parentId: 'orig',
        },
      };

      const groups = groupHistoryItems([version, original, other]);

      expect(groups).toHaveLength(1);
      expect(groups[0].data).toEqual([original, version, other]);
    });

    it('keeps a version top-level when its original is not in the list', () => {
      const version: HistoryItem = {
        kind: 'media',
        item: {
          ...asset('ver', FeatureType.SONG, new Date(2025, 0, 15, 12).toISOString()),
          parentId: 'gone',
        },
      };

      expect(groupHistoryItems([version])[0].data).toEqual([version]);
    });

    it('groups mixed entries by local calendar day, newest group first, keeping the originals', () => {
      const first: HistoryItem = {
        kind: 'image',
        item: image('a', new Date(2025, 0, 15, 12).toISOString()),
      };
      const second: HistoryItem = {
        kind: 'media',
        item: asset('b', FeatureType.SONG, new Date(2025, 0, 15, 9).toISOString()),
      };
      const third: HistoryItem = {
        kind: 'media',
        item: asset('c', FeatureType.MUSIC, new Date(2025, 0, 10, 12).toISOString()),
      };

      const groups = groupHistoryItems([third, second, first]);

      expect(groups.map((group) => group.title)).toEqual([
        'Wednesday, 15 January 2025',
        'Friday, 10 January 2025',
      ]);
      expect(groups[0].data).toEqual([first, second]);
      expect(groups[0].data[1]).toBe(second);
      expect(groups[1].data).toEqual([third]);
      expect(groups.every((group) => group.isDeleting === false)).toBe(true);
    });

    it('collects undated entries under Unknown', () => {
      const undated: HistoryItem = { kind: 'media', item: asset('u', FeatureType.SPEECH) };
      expect(groupHistoryItems([undated])).toEqual([
        { title: 'Unknown', data: [undated], isDeleting: false },
      ]);
    });

    it('returns no groups for no entries', () => {
      expect(groupHistoryItems([])).toEqual([]);
    });
  });
});

type MediaPage = { items: MediaAssetDto[]; nextCursor: string | null };

function mockMediaPages(...pages: Array<MediaPage | 'error' | 'empty'>) {
  const queue = [...pages];
  vi.mocked(useFetch).mockImplementation((() => ({
    json: async () => {
      const next = queue.shift();
      if (next === 'error') return { data: { value: null }, error: { value: new Error('boom') } };
      if (next === 'empty' || next === undefined) {
        return { data: { value: null }, error: { value: null } };
      }
      return { data: { value: next }, error: { value: null } };
    },
  })) as unknown as typeof useFetch);
}

const requestedUrls = () =>
  vi
    .mocked(useFetch)
    .mock.calls.map(([url]) => (typeof url === 'string' ? url : JSON.stringify(url)));

describe('useHistoryStore media', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(useFetch).mockReset();
  });

  it('starts with no media', () => {
    const store = useHistoryStore();
    expect(store.mediaAssets).toEqual([]);
    expect(store.isMediaLoading).toBe(false);
  });

  describe('loadMedia', () => {
    it('follows cursors until the list ends', async () => {
      const store = useHistoryStore();
      mockMediaPages(
        { items: [asset('1', FeatureType.SONG)], nextCursor: 'c1' },
        { items: [asset('2', FeatureType.MUSIC)], nextCursor: null },
      );

      await store.loadMedia();

      expect(store.mediaAssets.map((item) => item.id)).toEqual(['1', '2']);
      expect(requestedUrls()).toEqual([
        '/media/assets?limit=50',
        '/media/assets?limit=50&cursor=c1',
      ]);
      expect(store.isMediaLoading).toBe(false);
    });

    it('ignores a second call while one is in flight', async () => {
      const store = useHistoryStore();
      mockMediaPages({ items: [asset('1', FeatureType.SONG)], nextCursor: null });

      await Promise.all([store.loadMedia(), store.loadMedia()]);

      expect(vi.mocked(useFetch)).toHaveBeenCalledTimes(1);
    });

    it('keeps what already loaded when a later page fails', async () => {
      const store = useHistoryStore();
      mockMediaPages({ items: [asset('1', FeatureType.SONG)], nextCursor: 'c1' }, 'error');

      await store.loadMedia();

      expect(store.mediaAssets.map((item) => item.id)).toEqual(['1']);
      expect(store.isMediaLoading).toBe(false);
    });

    it('does not blank an existing list when the first page fails', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('keep', FeatureType.SONG)];
      mockMediaPages('error');

      await store.loadMedia();

      expect(store.mediaAssets.map((item) => item.id)).toEqual(['keep']);
    });

    it('treats a response without data as a failure', async () => {
      const store = useHistoryStore();
      mockMediaPages('empty');

      await store.loadMedia();

      expect(store.mediaAssets).toEqual([]);
      expect(store.isMediaLoading).toBe(false);
    });

    it('replaces the list with the fresh result when it has items', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('stale', FeatureType.SONG)];
      mockMediaPages({ items: [asset('fresh', FeatureType.MUSIC)], nextCursor: null });

      await store.loadMedia();

      expect(store.mediaAssets.map((item) => item.id)).toEqual(['fresh']);
    });

    // Pins current behaviour: an empty result cannot clear a populated list (see report).
    it('keeps an existing list when the server returns an empty page', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('stale', FeatureType.SONG)];
      mockMediaPages({ items: [], nextCursor: null });

      await store.loadMedia();

      expect(store.mediaAssets.map((item) => item.id)).toEqual(['stale']);
    });

    it('stops after 20 pages even when the cursor never ends', async () => {
      const store = useHistoryStore();
      vi.mocked(useFetch).mockImplementation((() => ({
        json: async () => ({
          data: { value: { items: [], nextCursor: 'again' } },
          error: { value: null },
        }),
      })) as unknown as typeof useFetch);

      await store.loadMedia();

      expect(vi.mocked(useFetch)).toHaveBeenCalledTimes(20);
      expect(store.isMediaLoading).toBe(false);
    });
  });

  describe('addMediaAsset', () => {
    it('puts a new asset first and replaces an existing one with the same id', () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('a', FeatureType.SONG), asset('b', FeatureType.MUSIC)];

      store.addMediaAsset({ ...asset('b', FeatureType.MUSIC), title: 'Renamed b' });
      store.addMediaAsset(asset('c', FeatureType.SPEECH));

      expect(store.mediaAssets.map((item) => item.id)).toEqual(['c', 'b', 'a']);
      expect(store.mediaAssets[1].title).toBe('Renamed b');
    });
  });

  describe('deleteMedia', () => {
    const mockDelete = (error: unknown) =>
      vi.mocked(useFetch).mockImplementation((() => ({
        text: async () => ({ error: { value: error } }),
      })) as unknown as typeof useFetch);

    it('removes the asset after the server confirms', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('a', FeatureType.SONG), asset('b/c', FeatureType.MUSIC)];
      mockDelete(null);

      const result = await store.deleteMedia('b/c');

      expect(result).toBe(true);
      expect(store.mediaAssets.map((item) => item.id)).toEqual(['a']);
      expect(vi.mocked(useFetch)).toHaveBeenCalledWith('/media/assets/b%2Fc', { method: 'DELETE' });
    });

    it('keeps the asset and returns false when the server rejects', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('a', FeatureType.SONG)];
      mockDelete(new Error('500'));

      const result = await store.deleteMedia('a');

      expect(result).toBe(false);
      expect(store.mediaAssets.map((item) => item.id)).toEqual(['a']);
    });
  });

  describe('library actions', () => {
    let toastApp: { snackbarText: string; snackbar: boolean };

    beforeEach(() => {
      toastApp = { snackbarText: '', snackbar: false };
      vi.mocked(useAppStore).mockReturnValue(toastApp as unknown as ReturnType<typeof useAppStore>);
    });

    const mockPatch = (result: MediaAssetDto | Error) =>
      vi.mocked(useFetch).mockImplementation((() => ({
        json: async () =>
          result instanceof Error
            ? { data: { value: null }, error: { value: result } }
            : { data: { value: result }, error: { value: null } },
      })) as unknown as typeof useFetch);

    it('drops the Tools tab and files tool outputs by output type', () => {
      expect(HISTORY_CHIPS.map((chip) => chip.id)).toEqual([
        'all',
        'images',
        'videos',
        'music',
        'songs',
        'speech',
      ]);
      const watermarkImage: HistoryItem = {
        kind: 'media',
        item: { ...asset('w', FeatureType.WATERMARK_IMAGE), type: 'image' },
      };
      const autocaption: HistoryItem = {
        kind: 'media',
        item: { ...asset('c', FeatureType.AUTOCAPTION), type: 'video' },
      };
      expect(matchesChip('images', watermarkImage)).toBe(true);
      expect(matchesChip('videos', autocaption)).toBe(true);
      expect(matchesChip('videos', watermarkImage)).toBe(false);
    });

    it('offers rename for media only', () => {
      expect(canRenameEntry({ kind: 'media', item: asset('a', FeatureType.SONG) })).toBe(true);
      expect(canRenameEntry({ kind: 'image', item: { _id: 'i' } as IImageObject })).toBe(false);
    });

    it('applies a favorite optimistically and keeps the server row', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('a', FeatureType.SONG)];
      mockPatch({ ...asset('a', FeatureType.SONG), favorite: true });

      expect(await store.favoriteMedia('a', true)).toBe(true);

      expect(store.mediaAssets[0].favorite).toBe(true);
      expect(vi.mocked(useFetch)).toHaveBeenCalledWith(
        '/media/assets/a',
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ favorite: true }) }),
      );
    });

    it('rolls a failed favorite back and raises a toast', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('a', FeatureType.SONG)];
      mockPatch(new Error('500'));

      expect(await store.favoriteMedia('a', true)).toBe(false);

      expect(store.mediaAssets[0].favorite).toBeUndefined();
      expect(toastApp.snackbar).toBe(true);
      expect(toastApp.snackbarText).not.toBe('');
    });

    it('rolls a failed rename back and raises a toast', async () => {
      const store = useHistoryStore();
      const original = asset('a', FeatureType.SONG);
      store.mediaAssets = [original];
      mockPatch(new Error('500'));

      expect(await store.renameMedia('a', '  New name ')).toBe(false);

      expect(store.mediaAssets[0].title).toBe(original.title);
      expect(toastApp.snackbar).toBe(true);
    });

    it('sends the trimmed title and rejects blank or over-long titles without a request', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('a', FeatureType.SONG)];
      mockPatch({ ...asset('a', FeatureType.SONG), title: 'New name' });

      expect(await store.renameMedia('a', '   ')).toBe(false);
      expect(await store.renameMedia('a', 'x'.repeat(121))).toBe(false);
      expect(vi.mocked(useFetch)).not.toHaveBeenCalled();

      expect(await store.renameMedia('a', '  New name ')).toBe(true);
      expect(vi.mocked(useFetch)).toHaveBeenCalledWith(
        '/media/assets/a',
        expect.objectContaining({ body: JSON.stringify({ title: 'New name' }) }),
      );
      expect(store.mediaAssets[0].title).toBe('New name');
    });

    describe('bulkDeleteMedia', () => {
      const ids = (count: number) => Array.from({ length: count }, (_, i) => `id${i}`);
      const mockBulk = (outcomes: Array<'ok' | 'error'>) => {
        const queue = [...outcomes];
        vi.mocked(useFetch).mockImplementation(((_url: string, init: { body: string }) => ({
          json: async () => {
            if (queue.shift() === 'error') {
              return { data: { value: null }, error: { value: new Error('boom') } };
            }
            const sent = (JSON.parse(init.body) as { ids: string[] }).ids;
            return {
              data: {
                value: {
                  results: sent.map((id) => ({ id, status: 'deleted', cloudinaryFailed: false })),
                },
              },
              error: { value: null },
            };
          },
        })) as unknown as typeof useFetch);
      };
      const sentSizes = () =>
        vi
          .mocked(useFetch)
          .mock.calls.map(
            ([, init]) =>
              (JSON.parse((init as { body: string }).body) as { ids: string[] }).ids.length,
          );

      it('sends selections over 100 as sequential chunks of 100', async () => {
        const store = useHistoryStore();
        store.mediaAssets = ids(250).map((id) => asset(id, FeatureType.MUSIC));
        mockBulk(['ok', 'ok', 'ok']);

        const result = await store.bulkDeleteMedia(ids(250));

        expect(sentSizes()).toEqual([100, 100, 50]);
        expect(result).toEqual({ deleted: 250, failed: 0 });
        expect(store.mediaAssets).toEqual([]);
      });

      it('counts a failed chunk, keeps its rows and still runs the later chunks', async () => {
        const store = useHistoryStore();
        store.mediaAssets = ids(150).map((id) => asset(id, FeatureType.MUSIC));
        mockBulk(['error', 'ok']);

        const result = await store.bulkDeleteMedia(ids(150));

        expect(result).toEqual({ deleted: 50, failed: 100 });
        expect(store.mediaAssets).toHaveLength(100);
      });
    });

    it('resumes paging from the kept cursor and skips duplicates', async () => {
      const store = useHistoryStore();
      store.mediaAssets = [asset('1', FeatureType.SONG)];
      store.mediaNextCursor = 'c1';
      mockMediaPages({
        items: [asset('1', FeatureType.SONG), asset('2', FeatureType.MUSIC)],
        nextCursor: null,
      });

      await store.loadMoreMedia();

      expect(store.mediaAssets.map((item) => item.id)).toEqual(['1', '2']);
      expect(store.hasMoreMedia).toBe(false);
      expect(requestedUrls()).toEqual(['/media/assets?limit=50&cursor=c1']);
    });

    it('keeps session sketch results newest first', () => {
      const store = useHistoryStore();
      store.addSketchResult({ _id: 's1' } as IImageObject);
      store.addSketchResult({ _id: 's2' } as IImageObject);
      expect(store.sketchSessionResults.map((item) => item._id)).toEqual(['s2', 's1']);
    });
  });
});

describe('local changes made while a page request is in flight', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    vi.mocked(useAppStore).mockReturnValue({} as ReturnType<typeof useAppStore>);
  });

  const row = (id: string) => asset(id, FeatureType.MUSIC);
  const ids = (list: readonly MediaAssetDto[]) => list.map((item) => item.id);

  /** Answers list GETs only when released, with the rows captured before any local change. */
  function holdListRequests() {
    const pending: Array<(page: MediaPage) => void> = [];
    const answers = new Map<string, unknown>();
    vi.mocked(useFetch).mockImplementation(((url: string, options?: { method?: string }) => ({
      json: () => {
        if (!options?.method) {
          return new Promise((resolve) =>
            pending.push((page) => resolve({ data: ref(page), error: ref(null) })),
          );
        }
        // An answer may be a promise, to hold that request open.
        return Promise.resolve(answers.get(`${options.method} ${url}`)).then((data) => ({
          data: ref(data),
          error: ref(data ? null : 'boom'),
        }));
      },
      text: () => Promise.resolve({ error: ref(answers.has(url) ? null : 'boom') }),
    })) as unknown as typeof useFetch);
    return {
      answers,
      release: (items: MediaAssetDto[], nextCursor: string | null = null) =>
        pending.shift()?.({ items, nextCursor }),
    };
  }

  async function startReload(...current: string[]) {
    const server = holdListRequests();
    const store = useHistoryStore();
    store.mediaAssets = current.map(row);
    const loading = store.loadMedia();
    return { server, store, loading };
  }

  it('does not bring back an asset deleted during the load', async () => {
    const { server, store, loading } = await startReload('a', 'b');
    server.answers.set('/media/assets/a', true);
    await store.deleteMedia('a');
    server.release([row('a'), row('b')]);
    await loading;
    expect(ids(store.mediaAssets)).toEqual(['b']);
  });

  it('does not bring back bulk-deleted assets, and keeps those whose chunk failed', async () => {
    const { server, store, loading } = await startReload('a', 'b', 'c');
    server.answers.set('POST /media/assets/delete', { results: [{ id: 'a' }, { id: 'b' }] });
    await store.bulkDeleteMedia(['a', 'b', 'c']);
    server.release([row('a'), row('b'), row('c')]);
    await loading;
    expect(ids(store.mediaAssets)).toEqual(['c']);
  });

  it('keeps an asset whose delete failed during the load', async () => {
    const { server, store, loading } = await startReload('a', 'b');
    await store.deleteMedia('a');
    server.release([row('a'), row('b')]);
    await loading;
    expect(ids(store.mediaAssets)).toEqual(['a', 'b']);
  });

  it('keeps an asset added during the load', async () => {
    const { server, store, loading } = await startReload('a');
    store.addMediaAsset(row('new'));
    server.release([row('a')]);
    await loading;
    expect(ids(store.mediaAssets)).toEqual(['new', 'a']);
  });

  it('keeps a favorite saved during the load', async () => {
    const { server, store, loading } = await startReload('a');
    server.answers.set('PATCH /media/assets/a', { ...row('a'), favorite: true });
    await store.favoriteMedia('a', true);
    server.release([row('a')]);
    await loading;
    expect(store.mediaAssets[0]?.favorite).toBe(true);
  });

  it('shows the old value when a favorite is rolled back during the load', async () => {
    const { server, store, loading } = await startReload('a');
    await store.favoriteMedia('a', true);
    server.release([row('a')]);
    await loading;
    expect(store.mediaAssets[0]?.favorite).toBeFalsy();
  });

  it.each([
    ['saved', { ...row('a'), favorite: true }],
    ['refused', undefined],
  ])('keeps a row deleted while its favorite was pending and then %s', async (_, reply) => {
    const { server, store, loading } = await startReload('a', 'b');
    let answer: (value: unknown) => void = () => {};
    server.answers.set('PATCH /media/assets/a', new Promise((resolve) => (answer = resolve)));
    server.answers.set('/media/assets/a', true);
    const favoriting = store.favoriteMedia('a', true);
    await store.deleteMedia('a');
    answer(reply);
    await favoriting;
    server.release([row('a'), row('b')]);
    await loading;
    expect(ids(store.mediaAssets)).toEqual(['b']);
  });

  it('does not append an asset deleted while loadMoreMedia is in flight', async () => {
    const server = holdListRequests();
    const store = useHistoryStore();
    store.mediaAssets = [row('a'), row('b')];
    store.mediaNextCursor = 'next';
    const loading = store.loadMoreMedia();
    server.answers.set('/media/assets/b', true);
    await store.deleteMedia('b');
    server.release([row('b'), row('c')]);
    await loading;
    expect(ids(store.mediaAssets)).toEqual(['a', 'c']);
  });

  it('forgets local changes once the load they raced has finished', async () => {
    const { server, store, loading } = await startReload('a');
    server.answers.set('/media/assets/a', true);
    await store.deleteMedia('a');
    server.release([row('a')]);
    await loading;
    const again = store.loadMedia();
    server.release([row('a')]);
    await again;
    expect(ids(store.mediaAssets)).toEqual(['a']);
  });
});
