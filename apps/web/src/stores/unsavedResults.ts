import type { MediaAssetDto } from '@visual-ai/shared';
import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

import {
  loadUnsavedEntries,
  saveUnsavedEntries,
  type UnsavedEntry,
} from '@/stores/unsavedResultsStorage';
import { useUserStore } from '@/stores/user';

/**
 * Results that were delivered but not stored: this list is the only way back to them. It is kept
 * apart from the tool pages, so a new source, another run or leaving the page cannot drop one, and
 * in sessionStorage, so a reload or the return from checkout cannot either.
 */
export const useUnsavedResultsStore = defineStore('unsavedResults', () => {
  const userStore = useUserStore();
  const entries = ref<UnsavedEntry[]>([]);

  const entriesOf = (userId: string) => entries.value.filter((entry) => entry.userId === userId);

  /** Newest first, for the signed-in user only. */
  function listFor(tool: string): UnsavedEntry[] {
    return entriesOf(userStore.userId).filter((entry) => entry.tool === tool);
  }

  function persist() {
    const { userId } = userStore;
    if (userId) saveUnsavedEntries(userId, entriesOf(userId));
  }

  function keep(tool: string, asset: MediaAssetDto) {
    if (asset.saved || entries.value.some((entry) => entry.asset.url === asset.url)) return;
    entries.value.unshift({ tool, userId: userStore.userId, asset, madeAt: Date.now() });
    persist();
  }

  /** By url: a file that was never stored has no id of its own to rely on. */
  function discard({ url }: Pick<MediaAssetDto, 'url'>) {
    entries.value = entries.value.filter((entry) => entry.asset.url !== url);
    persist();
  }

  // The user is known only once sign-in has loaded. Sync, so nothing is kept before the restore.
  watch(
    () => userStore.userId,
    (userId) => {
      if (!userId || entriesOf(userId).length) return;
      entries.value.push(...loadUnsavedEntries(userId));
    },
    { immediate: true, flush: 'sync' },
  );

  return { listFor, keep, discard };
});
