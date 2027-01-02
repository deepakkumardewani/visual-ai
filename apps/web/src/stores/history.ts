import {
  getHistoryFullLevel,
  HISTORY_CAP,
  MEDIA_BULK_DELETE_MAX,
  MEDIA_TITLE_MAX,
  type HistoryFullLevel,
  type IImageObject,
  type MediaAssetBulkDeleteResponse,
  type MediaAssetDto,
  type MediaAssetListResponse,
  type MediaAssetPatch,
} from '@visual-ai/shared';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

import { groupByDate } from '@/pages/utils';
import { useAppStore } from '@/stores/app';
import { useUserStore } from '@/stores/user';
import { useFetch } from '@/composables/useFetch';
import { createLogger } from '@/utils/logger';

const log = createLogger('history');

// The Tools tab is gone: tool outputs file under Images or Videos by output type (R42).
export { HISTORY_CHIPS, matchesChip } from '@/pages/utils';

const MEDIA_ASSETS_PATH = '/media/assets';
/** Assets per request; the loader follows cursors until the list ends. */
const MEDIA_PAGE_SIZE = 50;
/** Hard stop so a misbehaving cursor can never loop forever. */
const MEDIA_MAX_PAGES = 20;
const MEDIA_BULK_DELETE_PATH = `${MEDIA_ASSETS_PATH}/delete`;
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const FAVORITE_FAILED_MESSAGE = "Couldn't update the favorite. Try again.";
const RENAME_FAILED_MESSAGE = "Couldn't rename the track. Try again.";

export interface BulkMediaDeleteSummary {
  deleted: number;
  failed: number;
}

/** Only audio and video assets carry a title; images show their prompt and cannot be renamed (R46). */
export function canRenameEntry(entry: HistoryItem): boolean {
  return entry.kind === 'media';
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    chunks.push(items.slice(start, start + size));
  }
  return chunks;
}

function showToast(message: string) {
  const appStore = useAppStore();
  appStore.snackbarText = message;
  appStore.snackbar = true;
}

export type HistoryItem =
  | { kind: 'image'; item: IImageObject }
  | { kind: 'media'; item: MediaAssetDto };

export interface HistoryGroup {
  title: string;
  data: HistoryItem[];
  isDeleting: boolean;
}

export function getHistoryItemId(entry: HistoryItem): string {
  return (entry.kind === 'image' ? entry.item._id : entry.item.id) ?? '';
}

function getHistoryItemTime(entry: HistoryItem): number {
  const createdAt = entry.item.createdAt;
  return createdAt ? new Date(createdAt).getTime() : 0;
}

export function getHistoryItemFeature(entry: HistoryItem): string {
  return entry.kind === 'image' ? entry.item.featureType : entry.item.feature;
}

/** Images and media as one list, newest first. */
export function mergeHistoryItems(
  images: readonly IImageObject[],
  media: readonly MediaAssetDto[],
): HistoryItem[] {
  const entries: HistoryItem[] = [
    ...images.map((item): HistoryItem => ({ kind: 'image', item })),
    ...media.map((item): HistoryItem => ({ kind: 'media', item })),
  ];
  return entries.sort((a, b) => getHistoryItemTime(b) - getHistoryItemTime(a));
}

/** Splits out versions whose original is in `entries`; others stay top-level. */
function splitVersions(entries: readonly HistoryItem[]) {
  const versionsByParent = new Map<string, HistoryItem[]>();
  const top: HistoryItem[] = [];
  const ids = new Set(entries.map(getHistoryItemId));
  for (const entry of entries) {
    const parentId = entry.kind === 'media' ? entry.item.parentId : undefined;
    if (!parentId || !ids.has(parentId)) {
      top.push(entry);
      continue;
    }
    versionsByParent.set(parentId, [...(versionsByParent.get(parentId) ?? []), entry]);
  }
  return { top, versionsByParent };
}

/**
 * Reuses groupByDate (which only reads createdAt) so media and images share one set of date
 * headings; shells carry an index key so the original entries are recovered after grouping.
 */
export function groupHistoryItems(entries: readonly HistoryItem[]): HistoryGroup[] {
  // Versions are not dated on their own: they follow their original into its date group, so the
  // date sort cannot separate a song from its edits.
  const { top, versionsByParent } = splitVersions(entries);
  const shells = top.map(
    (entry, index) => ({ _id: String(index), createdAt: entry.item.createdAt }) as IImageObject,
  );
  return groupByDate(shells).map((group) => ({
    title: group.title,
    isDeleting: group.isDeleting,
    data: group.data.flatMap((shell) => {
      const entry = top[Number(shell._id)];
      return [entry, ...(versionsByParent.get(getHistoryItemId(entry)) ?? [])];
    }),
  }));
}

export const useHistoryStore = defineStore('history', () => {
  const selectedSize = ref('medium');
  const searchQuery = ref('');
  const selectedFeatureTypes = ref<string[]>([]);
  const mediaAssets = ref<MediaAssetDto[]>([]);
  const isMediaLoading = ref(false);
  /** The last full load got no first page: the view shows its error state, never a stale list. */
  const mediaLoadFailed = ref(false);
  const isBulkDeleting = ref(false);
  const isBulkFavoriting = ref(false);
  const isBulkDownloading = ref(false);
  /** Cursor of the next unloaded media page; null once the list has ended. */
  const mediaNextCursor = ref<string | null>(null);
  /** Sketch results of this session, shown first in the Sketch pane before the saved history. */
  const sketchSessionResults = ref<IImageObject[]>([]);

  const userStore = useUserStore();
  const historyCap = computed(() => HISTORY_CAP[userStore.plan]);
  // Only entries with an `_id` are saved server-side; unsaved at-cap results also live in
  // `userStore.history` and must not count toward the cap.
  const savedCount = computed(() => userStore.history.filter((item) => item._id).length);
  // Users over the cap (e.g. downgraded) evaluate as full.
  // Unknown until the user sync finishes, so no note flashes while loading.
  const historyFullLevel = computed<HistoryFullLevel>(() =>
    userStore.isReady ? getHistoryFullLevel(savedCount.value, historyCap.value) : 'none',
  );

  async function fetchMediaPage(cursor: string | null): Promise<MediaAssetListResponse | null> {
    const query = new URLSearchParams({ limit: String(MEDIA_PAGE_SIZE) });
    if (cursor) query.set('cursor', cursor);
    const { data, error } = await useFetch(
      `${MEDIA_ASSETS_PATH}?${query}`,
    ).json<MediaAssetListResponse>();
    if (error.value || !data.value) {
      log.error('loadMedia failed', { error: error.value, cursor });
      return null;
    }
    return data.value;
  }

  const hasMoreMedia = computed(() => mediaNextCursor.value !== null);

  // A page response can predate changes made while it was in flight, so those are replayed on it.
  // null marks a delete.
  const editsDuringLoad = new Map<string, MediaAssetDto | null>();
  const addedDuringLoad = new Set<string>();

  function startMediaRequest() {
    isMediaLoading.value = true;
    editsDuringLoad.clear();
    addedDuringLoad.clear();
  }

  function recordEdit(id: string, next: MediaAssetDto | null) {
    if (isMediaLoading.value) editsDuringLoad.set(id, next);
  }

  function applyLocalEdits(fetched: readonly MediaAssetDto[]): MediaAssetDto[] {
    return fetched.flatMap((asset) => {
      const edit = editsDuringLoad.get(asset.id);
      if (edit === undefined) return [asset];
      return edit ? [edit] : [];
    });
  }

  function replaceList(fetched: readonly MediaAssetDto[]) {
    const fresh = applyLocalEdits(fetched);
    const known = new Set(fresh.map((asset) => asset.id));
    const unseen = mediaAssets.value.filter(
      (asset) => addedDuringLoad.has(asset.id) && !known.has(asset.id),
    );
    mediaAssets.value = [...unseen, ...fresh];
  }

  function removeMedia(ids: ReadonlySet<string>) {
    ids.forEach((id) => recordEdit(id, null));
    mediaAssets.value = mediaAssets.value.filter((asset) => !ids.has(asset.id));
  }

  async function loadMedia() {
    if (isMediaLoading.value) return;
    startMediaRequest();
    mediaLoadFailed.value = false;
    const loaded: MediaAssetDto[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MEDIA_MAX_PAGES; page += 1) {
      const response = await fetchMediaPage(cursor);
      if (!response) {
        mediaLoadFailed.value = page === 0;
        break;
      }
      loaded.push(...response.items);
      cursor = response.nextCursor;
      if (!cursor) break;
    }
    // A failed page keeps what already loaded instead of blanking the list.
    if (loaded.length > 0 || mediaAssets.value.length === 0) replaceList(loaded);
    // Kept when the page cap or a failed page stopped the loop, so loadMoreMedia can resume.
    mediaNextCursor.value = cursor;
    isMediaLoading.value = false;
  }

  /** Appends the next unloaded page; a failed page leaves the cursor so it can be retried. */
  async function loadMoreMedia() {
    const cursor = mediaNextCursor.value;
    if (isMediaLoading.value || !cursor) return;
    startMediaRequest();
    const response = await fetchMediaPage(cursor);
    if (response) {
      const known = new Set(mediaAssets.value.map((asset) => asset.id));
      mediaAssets.value = [
        ...mediaAssets.value,
        ...applyLocalEdits(response.items).filter((asset) => !known.has(asset.id)),
      ];
      mediaNextCursor.value = response.nextCursor;
    }
    isMediaLoading.value = false;
  }

  function replaceMedia(id: string, next: MediaAssetDto) {
    // A delete that already happened wins over a late favorite or rename answer.
    if (editsDuringLoad.get(id) !== null) recordEdit(id, next);
    mediaAssets.value = mediaAssets.value.map((asset) => (asset.id === id ? next : asset));
  }

  /**
   * Optimistic PATCH: the list updates at once; a failed request restores the previous row and
   * raises a toast. Returns true when the server accepted the change.
   */
  async function patchMedia(
    id: string,
    patch: MediaAssetPatch,
    failureMessage: string,
  ): Promise<boolean> {
    const previous = mediaAssets.value.find((asset) => asset.id === id);
    if (!previous) return false;
    replaceMedia(id, { ...previous, ...patch });
    const { data, error } = await useFetch(`${MEDIA_ASSETS_PATH}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: JSON_HEADERS,
      body: JSON.stringify(patch),
    }).json<MediaAssetDto>();
    if (error.value || !data.value) {
      log.error('patchMedia failed', { error: error.value, assetId: id, patch });
      replaceMedia(id, previous);
      showToast(failureMessage);
      return false;
    }
    replaceMedia(id, data.value);
    return true;
  }

  function favoriteMedia(id: string, favorite: boolean): Promise<boolean> {
    return patchMedia(id, { favorite }, FAVORITE_FAILED_MESSAGE);
  }

  /** Rejects empty and over-long titles before any request; the view shows the inline message. */
  function renameMedia(id: string, title: string): Promise<boolean> {
    const trimmed = title.trim();
    if (!trimmed || trimmed.length > MEDIA_TITLE_MAX) return Promise.resolve(false);
    return patchMedia(id, { title: trimmed }, RENAME_FAILED_MESSAGE);
  }

  async function deleteMediaChunk(ids: string[]): Promise<BulkMediaDeleteSummary> {
    const { data, error } = await useFetch(MEDIA_BULK_DELETE_PATH, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ ids }),
    }).json<MediaAssetBulkDeleteResponse>();
    if (error.value || !data.value) {
      log.error('bulkDeleteMedia chunk failed', { error: error.value, count: ids.length });
      return { deleted: 0, failed: ids.length };
    }
    // not_found means the row is already gone, which is what the user asked for.
    const gone = new Set(data.value.results.map((result) => result.id));
    removeMedia(gone);
    return { deleted: gone.size, failed: ids.length - gone.size };
  }

  /** Sequential chunks of MEDIA_BULK_DELETE_MAX; a failed chunk is counted and the rest still run. */
  async function bulkDeleteMedia(ids: readonly string[]): Promise<BulkMediaDeleteSummary> {
    const total: BulkMediaDeleteSummary = { deleted: 0, failed: 0 };
    for (const batch of chunk(ids, MEDIA_BULK_DELETE_MAX)) {
      const result = await deleteMediaChunk(batch);
      total.deleted += result.deleted;
      total.failed += result.failed;
    }
    return total;
  }

  function addSketchResult(item: IImageObject) {
    sketchSessionResults.value = [item, ...sketchSessionResults.value];
  }

  /** Adds a freshly created asset (such as a saved version) without refetching the list. */
  function addMediaAsset(asset: MediaAssetDto) {
    recordEdit(asset.id, asset);
    if (isMediaLoading.value) addedDuringLoad.add(asset.id);
    mediaAssets.value = [asset, ...mediaAssets.value.filter((item) => item.id !== asset.id)];
  }

  /** Returns true once the server confirmed the delete and the asset left the list. */
  async function deleteMedia(id: string): Promise<boolean> {
    const { error } = await useFetch(`${MEDIA_ASSETS_PATH}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }).text();
    if (error.value) {
      log.error('deleteMedia failed', { error: error.value, assetId: id });
      return false;
    }
    removeMedia(new Set([id]));
    return true;
  }

  return {
    historyCap,
    savedCount,
    historyFullLevel,
    selectedSize,
    searchQuery,
    selectedFeatureTypes,
    mediaAssets,
    isMediaLoading,
    mediaLoadFailed,
    isBulkDeleting,
    isBulkFavoriting,
    isBulkDownloading,
    mediaNextCursor,
    hasMoreMedia,
    sketchSessionResults,
    loadMedia,
    loadMoreMedia,
    addMediaAsset,
    deleteMedia,
    favoriteMedia,
    renameMedia,
    bulkDeleteMedia,
    addSketchResult,
  };
});
