import { computed, nextTick, ref } from 'vue';

import type { MediaAssetDto } from '@visual-ai/shared';

import { useAppStore } from '@/stores/app';
import { usePlayerStore } from '@/stores/player';

import { focusDialogOf, isFocusLost } from '@/utils/focus';

interface DeleteDialogOptions {
  /** Resolves to whether the item is gone. */
  remove: (asset: MediaAssetDto) => Promise<boolean>;
  /** Called before the delete, while the item is still listed; returns where focus goes after it. */
  planFocus: (asset: MediaAssetDto) => () => void;
  onDeleted?: (asset: MediaAssetDto) => void;
}

/**
 * State for a "delete this item?" dialog. Busy state is kept per item: a dialog can be dismissed
 * while its delete runs, and another item's dialog must then open idle and stay open.
 */
export function useDeleteDialog({ remove, planFocus, onDeleted }: DeleteDialogOptions) {
  const appStore = useAppStore();
  const player = usePlayerStore();
  const pendingDelete = ref<MediaAssetDto | null>(null);
  const deletingIds = ref(new Set<string>());
  const isDeleting = computed(
    () => pendingDelete.value !== null && deletingIds.value.has(pendingDelete.value.id),
  );

  function closeDelete() {
    pendingDelete.value = null;
  }

  function showResult(asset: MediaAssetDto, result: { deleted: boolean; wasDismissed: boolean }) {
    // Named once dismissed: another item's dialog may be open, and the failure is not about it.
    const failure = result.wasDismissed
      ? `Could not delete "${asset.title}".`
      : 'Could not delete.';
    // A "ready" toast may still be up, and its button would act on the deleted file.
    appStore.snackbarDetail = null;
    appStore.snackbarText = result.deleted ? 'Deleted' : `${failure} Please try again.`;
    appStore.snackbar = true;
  }

  async function confirmDelete(event: Event) {
    const asset = pendingDelete.value;
    if (!asset || deletingIds.value.has(asset.id)) return;
    focusDialogOf(event);
    const moveFocus = planFocus(asset);
    deletingIds.value.add(asset.id);
    const deleted = await remove(asset).finally(() => deletingIds.value.delete(asset.id));
    const wasDismissed = pendingDelete.value?.id !== asset.id;
    if (!wasDismissed) closeDelete();
    if (deleted) {
      // A deleted track stops if it is loaded and leaves previous / next either way (R79).
      player.closeIfPlaying(asset.id);
      onDeleted?.(asset);
    }
    showResult(asset, { deleted, wasDismissed });
    if (!deleted) return;
    await nextTick();
    // AppModal hands focus back to the deleted item's trigger on the next frame; this runs after it.
    requestAnimationFrame(() => {
      if (pendingDelete.value) return;
      if (!wasDismissed || isFocusLost()) moveFocus();
    });
  }

  return { pendingDelete, isDeleting, closeDelete, confirmDelete };
}
