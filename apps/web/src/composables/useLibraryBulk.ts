import { computed, nextTick, ref, type ComputedRef } from 'vue';

import { useAppStore } from '@/stores/app';
import { getHistoryItemId, useHistoryStore, type HistoryItem } from '@/stores/history';
import { usePlayerStore } from '@/stores/player';

import { isEntryFavorite } from '@/composables/useLibraryFilters';
import { downloadMediaFile } from '@/utils/downloadMedia';
import { isFocusLost } from '@/utils/focus';
import {
  bulkDeleteHistoryItems,
  bulkDownload,
  bulkFavorite,
  toggleImageFavorite,
} from '@/utils/helpers';

/** Motion M17: the deleted items fade for this long before they leave the list. */
const LEAVE_MS = 260;

interface LibraryBulkOptions {
  /** The selection, in the order it is drawn. */
  entries: ComputedRef<readonly HistoryItem[]>;
  shownIds: ComputedRef<readonly string[]>;
  endSelection: () => void;
  /** The action bar holds focus, which is lost when the bar leaves. */
  isFocusInBar: () => boolean;
  /** Focuses the item, or the heading when it is gone or not given. */
  focusItem: (id: string | undefined) => void;
}

const plural = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Download, Favorite and Delete for a mixed selection; each reports how many failed (R47). */
export function useLibraryBulk(options: LibraryBulkOptions) {
  const { entries, shownIds, endSelection, isFocusInBar, focusItem } = options;
  const appStore = useAppStore();
  const historyStore = useHistoryStore();
  const player = usePlayerStore();

  const isBusy = ref(false);
  const isConfirmOpen = ref(false);
  const leavingIds = ref<ReadonlySet<string>>(new Set());
  const allFavorite = computed(
    () => entries.value.length > 0 && entries.value.every(isEntryFavorite),
  );

  function toast(text: string) {
    appStore.snackbarText = text;
    appStore.snackbarDetail = null;
    appStore.snackbar = true;
  }

  function report(total: number, failed: number, words: { done: string; verb: string }) {
    toast(
      failed > 0
        ? `${plural(failed)} could not be ${words.verb}.`
        : `${words.done} ${plural(total)}`,
    );
  }

  /** The bar leaves with the selection, so focus moves to the first item that was acted on. */
  async function finish(focusId: string | undefined) {
    // Asked first: the bar fades out, so its focused button is still there after the tick.
    const wasFocusInBar = isFocusInBar();
    endSelection();
    await nextTick();
    if (wasFocusInBar || isFocusLost()) focusItem(focusId);
  }

  /** Leaves select mode without acting on the items: the bar's X, Esc, or after an album add. */
  async function exit() {
    // Select mode starts with nothing ticked, so there may be no first item.
    const first = entries.value.at(0);
    await finish(first && getHistoryItemId(first));
  }

  async function download() {
    const targets = [...entries.value];
    if (isBusy.value || targets.length === 0) return;
    isBusy.value = true;
    const images = targets.flatMap((entry) => (entry.kind === 'image' ? [entry.item] : []));
    const media = targets.flatMap((entry) => (entry.kind === 'media' ? [entry.item] : []));
    let failed = images.length ? await bulkDownload(images) : 0;
    // One at a time: browsers drop downloads that start together.
    for (const asset of media) if (!(await downloadMediaFile(asset))) failed += 1;
    isBusy.value = false;
    report(targets.length, failed, { done: 'Downloaded', verb: 'downloaded' });
    await finish(getHistoryItemId(targets[0]));
  }

  async function favoriteImages(images: Extract<HistoryItem, { kind: 'image' }>['item'][]) {
    if (images.length === 0) return 0;
    return bulkFavorite(images);
  }

  /** There is no bulk "remove favorite" for images, only the single toggle. */
  async function unfavoriteImages(images: Extract<HistoryItem, { kind: 'image' }>['item'][]) {
    let failed = 0;
    for (const image of images) {
      if (image._id && !(await toggleImageFavorite(image._id))) failed += 1;
    }
    return failed;
  }

  async function favorite() {
    const next = !allFavorite.value;
    const all = [...entries.value];
    const targets = all.filter((entry) => isEntryFavorite(entry) !== next);
    if (isBusy.value || targets.length === 0) return;
    isBusy.value = true;
    const images = targets.flatMap((entry) => (entry.kind === 'image' ? [entry.item] : []));
    const media = targets.flatMap((entry) => (entry.kind === 'media' ? [entry.item] : []));
    const saved = await Promise.all(
      media.map((asset) => historyStore.favoriteMedia(asset.id, next)),
    );
    const failedImages = await (next ? favoriteImages(images) : unfavoriteImages(images));
    isBusy.value = false;
    report(all.length, saved.filter((isSaved) => !isSaved).length + failedImages, {
      done: next ? 'Favorited' : 'Unfavorited',
      verb: 'updated',
    });
    await finish(getHistoryItemId(all[0]));
  }

  /** The item after the last deleted one, else the nearest one before it. */
  function neighbourOf(ids: ReadonlySet<string>): string | undefined {
    const shown = shownIds.value;
    const last = shown.reduce((found, id, index) => (ids.has(id) ? index : found), -1);
    const isKept = (id: string) => !ids.has(id);
    return shown.slice(last + 1).find(isKept) ?? shown.slice(0, last).reverse().find(isKept);
  }

  /** A track that no longer exists cannot keep playing or stay in previous / next (R79). */
  function forgetDeletedTracks(ids: ReadonlySet<string>) {
    const kept = new Set(historyStore.mediaAssets.map((asset) => asset.id));
    for (const id of ids) if (!kept.has(id)) player.closeIfPlaying(id);
  }

  async function confirmDelete() {
    const targets = [...entries.value];
    if (isBusy.value || targets.length === 0) return;
    isBusy.value = true;
    const ids = new Set(targets.map(getHistoryItemId));
    const neighbourId = neighbourOf(ids);
    isConfirmOpen.value = false;
    leavingIds.value = ids;
    endSelection();
    await nextTick();
    // AppModal hands focus back to the bar's Delete button first, which has just left.
    requestAnimationFrame(() => focusItem(neighbourId));
    if (!prefersReducedMotion()) await wait(LEAVE_MS);
    const failed = await bulkDeleteHistoryItems(targets);
    leavingIds.value = new Set();
    isBusy.value = false;
    forgetDeletedTracks(ids);
    // A partial failure is already toasted with its count.
    if (failed === 0) toast(`Deleted ${plural(targets.length)}`);
    await nextTick();
    if (isFocusLost()) focusItem(neighbourId);
  }

  return {
    isBusy,
    isConfirmOpen,
    leavingIds,
    allFavorite,
    exit,
    download,
    favorite,
    confirmDelete,
  };
}
