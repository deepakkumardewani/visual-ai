import type { MediaAssetDto } from '@visual-ai/shared';
import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { computed, effectScope, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAppStore } from '@/stores/app';
import { useHistoryStore, type HistoryItem } from '@/stores/history';
import { usePlayerStore } from '@/stores/player';

import { makeImageObject } from '@/test/imageFixtures';

import { useLibraryBulk } from './useLibraryBulk';

const boundary = vi.hoisted(() => ({
  bulkDownload: vi.fn(),
  bulkFavorite: vi.fn(),
  toggleImageFavorite: vi.fn(),
  bulkDeleteHistoryItems: vi.fn(),
  downloadMediaFile: vi.fn(),
}));
vi.mock('@/utils/helpers', async (original) => ({
  ...(await original<typeof import('@/utils/helpers')>()),
  ...boundary,
}));
vi.mock('@/utils/downloadMedia', () => ({ downloadMediaFile: boundary.downloadMediaFile }));

const media = (id: string, favorite = false): HistoryItem => ({
  kind: 'media',
  item: { id, type: 'audio', title: id, favorite } as MediaAssetDto,
});
const image = (id: string, isFavorite = false): HistoryItem => ({
  kind: 'image',
  item: makeImageObject({ _id: id, isFavorite }),
});

function setup(selected: HistoryItem[], shown: string[] = [], isFocusInBar = () => false) {
  const entries = ref(selected);
  const endSelection = vi.fn();
  const focusItem = vi.fn();
  const bulk = effectScope().run(() =>
    useLibraryBulk({
      entries: computed(() => entries.value),
      shownIds: computed(() => shown),
      endSelection,
      isFocusInBar,
      focusItem,
    }),
  )!;
  return { bulk, endSelection, focusItem };
}

function setReducedMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches }));
}

const toastText = () => useAppStore().snackbarText;

describe('useLibraryBulk', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.resetAllMocks();
    boundary.bulkDownload.mockResolvedValue(0);
    boundary.bulkFavorite.mockResolvedValue(0);
    boundary.toggleImageFavorite.mockResolvedValue(true);
    boundary.bulkDeleteHistoryItems.mockResolvedValue(0);
    boundary.downloadMediaFile.mockResolvedValue(true);
    vi.spyOn(useHistoryStore(), 'favoriteMedia').mockResolvedValue(true);
    setReducedMotion(true);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    [[] as HistoryItem[], false],
    [[media('a', true), image('i', true)], true],
    [[media('a', true), image('i')], false],
  ])('reports whether every selected item is a favorite', (selected, expected) => {
    expect(setup(selected).bulk.allFavorite.value).toBe(expected);
  });

  it('takes every deleted track out of previous / next, not only the loaded one (R79)', async () => {
    setReducedMotion(true);
    vi.stubGlobal('requestAnimationFrame', vi.fn());
    const closeIfPlaying = vi.spyOn(usePlayerStore(), 'closeIfPlaying');
    await setup([media('a'), media('b')]).bulk.confirmDelete();
    expect(closeIfPlaying.mock.calls).toEqual([['a'], ['b']]);
  });

  describe('exit', () => {
    it('moves focus to the first selected item while the bar still holds it', async () => {
      const button = document.body.appendChild(document.createElement('button'));
      button.focus();
      const { bulk, endSelection, focusItem } = setup([media('a'), media('b')], [], () => true);

      await bulk.exit();

      expect(endSelection).toHaveBeenCalledTimes(1);
      expect(focusItem).toHaveBeenCalledExactlyOnceWith('a');
      button.remove();
    });

    it('ends the selection and falls back to the heading when nothing is selected', async () => {
      const { bulk, endSelection, focusItem } = setup([], [], () => true);

      await bulk.exit();

      expect(endSelection).toHaveBeenCalledTimes(1);
      expect(focusItem).toHaveBeenCalledExactlyOnceWith(undefined);
    });

    it('leaves focus on a control outside the bar', async () => {
      const button = document.body.appendChild(document.createElement('button'));
      button.focus();
      const { bulk, focusItem } = setup([media('a')]);

      await bulk.exit();

      expect(focusItem).not.toHaveBeenCalled();
      button.remove();
    });
  });

  describe('download', () => {
    it('saves images and media, confirms the count and ends the selection', async () => {
      const { bulk, endSelection, focusItem } = setup([image('i'), media('a')]);

      await bulk.download();

      expect(boundary.bulkDownload).toHaveBeenCalledTimes(1);
      expect(boundary.downloadMediaFile).toHaveBeenCalledTimes(1);
      expect(toastText()).toBe('Downloaded 2 items');
      expect(endSelection).toHaveBeenCalledTimes(1);
      expect(focusItem).toHaveBeenCalledWith('i');
      expect(bulk.isBusy.value).toBe(false);
    });

    it('names how many could not be downloaded', async () => {
      boundary.bulkDownload.mockResolvedValue(1);
      boundary.downloadMediaFile.mockResolvedValue(false);
      const { bulk } = setup([image('i'), media('a')]);

      await bulk.download();

      expect(toastText()).toBe('2 items could not be downloaded.');
    });

    it('leaves focus where it is when it was not lost', async () => {
      const button = document.body.appendChild(document.createElement('button'));
      button.focus();
      const { bulk, focusItem } = setup([media('a')]);

      await bulk.download();

      expect(boundary.bulkDownload).not.toHaveBeenCalled();
      expect(toastText()).toBe('Downloaded 1 item');
      expect(focusItem).not.toHaveBeenCalled();
      button.remove();
    });

    it('does nothing with an empty selection', async () => {
      const { bulk, endSelection } = setup([]);

      await bulk.download();

      expect(endSelection).not.toHaveBeenCalled();
    });

    it('ignores a second request while one is running', async () => {
      const { bulk } = setup([media('a')]);

      const first = bulk.download();
      expect(bulk.isBusy.value).toBe(true);
      await bulk.download();
      await first;

      expect(boundary.downloadMediaFile).toHaveBeenCalledTimes(1);
    });
  });

  describe('favorite', () => {
    it('favorites only the items that are not favorites yet', async () => {
      const { bulk, endSelection } = setup([media('a', true), media('b'), image('i')]);

      await bulk.favorite();

      expect(useHistoryStore().favoriteMedia).toHaveBeenCalledExactlyOnceWith('b', true);
      expect(boundary.bulkFavorite).toHaveBeenCalledTimes(1);
      expect(toastText()).toBe('Favorited 3 items');
      expect(endSelection).toHaveBeenCalledTimes(1);
    });

    it('removes the favorite from all when all are favorites', async () => {
      const { bulk } = setup([media('a', true), image('i', true)]);

      await bulk.favorite();

      expect(useHistoryStore().favoriteMedia).toHaveBeenCalledExactlyOnceWith('a', false);
      expect(boundary.toggleImageFavorite).toHaveBeenCalledExactlyOnceWith('i');
      expect(toastText()).toBe('Unfavorited 2 items');
    });

    it.each([
      ['favoriting', false],
      ['unfavoriting', true],
    ])('names the failed count when %s partly fails', async (_name, isFavorite) => {
      vi.mocked(useHistoryStore().favoriteMedia).mockResolvedValue(false);
      boundary.bulkFavorite.mockResolvedValue(1);
      boundary.toggleImageFavorite.mockResolvedValue(false);
      const { bulk } = setup([media('a', isFavorite), image('i', isFavorite)]);

      await bulk.favorite();

      expect(toastText()).toBe('2 items could not be updated.');
    });

    it('does not call the image endpoint for a media-only selection', async () => {
      const { bulk } = setup([media('a')]);

      await bulk.favorite();

      expect(boundary.bulkFavorite).not.toHaveBeenCalled();
    });

    it('does nothing with an empty selection', async () => {
      const { bulk, endSelection } = setup([]);

      await bulk.favorite();

      expect(endSelection).not.toHaveBeenCalled();
    });
  });

  describe('confirmDelete', () => {
    it.each([
      ['the next one', ['b'], 'c'],
      ['the previous one when the last goes', ['d'], 'c'],
      ['nothing when all go', ['a', 'b', 'c', 'd'], undefined],
    ])('focuses %s', async (_name, deleted, expected) => {
      const { bulk, focusItem } = setup(
        deleted.map((id) => media(id)),
        ['a', 'b', 'c', 'd'],
      );

      await bulk.confirmDelete();
      await flushPromises();

      expect(focusItem).toHaveBeenLastCalledWith(expected);
    });

    it('closes the dialog, ends the selection and confirms the count', async () => {
      const selected = [media('a'), image('i')];
      const { bulk, endSelection } = setup(selected);
      bulk.isConfirmOpen.value = true;

      await bulk.confirmDelete();

      expect(bulk.isConfirmOpen.value).toBe(false);
      expect(boundary.bulkDeleteHistoryItems).toHaveBeenCalledExactlyOnceWith(selected);
      expect(endSelection).toHaveBeenCalledTimes(1);
      expect(toastText()).toBe('Deleted 2 items');
      expect(bulk.leavingIds.value.size).toBe(0);
      expect(bulk.isBusy.value).toBe(false);
    });

    it('keeps the partial-failure toast instead of claiming success', async () => {
      boundary.bulkDeleteHistoryItems.mockImplementation(async () => {
        useAppStore().snackbarText = '1 item could not be deleted.';
        return 1;
      });
      const { bulk } = setup([media('a'), media('b')]);

      await bulk.confirmDelete();

      expect(toastText()).toBe('1 item could not be deleted.');
    });

    it('does not move focus a second time when the neighbour still has it', async () => {
      vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => {
        frame(0);
        return 0;
      });
      const button = document.body.appendChild(document.createElement('button'));
      const { bulk, focusItem } = setup([media('a')], ['a', 'b']);
      focusItem.mockImplementation(() => button.focus());

      await bulk.confirmDelete();

      expect(focusItem).toHaveBeenCalledExactlyOnceWith('b');
      expect(document.activeElement).toBe(button);
      button.remove();
    });

    it('lets the items fade for 260ms before deleting them', async () => {
      vi.useFakeTimers();
      setReducedMotion(false);
      const { bulk } = setup([media('a')]);

      const done = bulk.confirmDelete();
      await vi.advanceTimersByTimeAsync(259);
      expect([...bulk.leavingIds.value]).toEqual(['a']);
      expect(boundary.bulkDeleteHistoryItems).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await done;

      expect(boundary.bulkDeleteHistoryItems).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['closes the player when the loaded track was deleted', 'a', [], null],
      ['keeps playing another track', 'z', [], 'z'],
      ['keeps playing a track whose delete failed', 'a', ['a'], 'a'],
    ])('%s', async (_name, playing, remaining, stillLoaded) => {
      const player = usePlayerStore();
      await player.play({ id: playing, title: 't', src: 'https://cdn.test/t.mp3' });
      useHistoryStore().mediaAssets = remaining.map((id) => ({ id }) as MediaAssetDto);
      const { bulk } = setup([media('a')]);

      await bulk.confirmDelete();

      expect(player.nowPlayingId).toBe(stillLoaded);
    });

    it('does nothing with an empty selection', async () => {
      const { bulk } = setup([]);

      await bulk.confirmDelete();

      expect(boundary.bulkDeleteHistoryItems).not.toHaveBeenCalled();
    });
  });
});
