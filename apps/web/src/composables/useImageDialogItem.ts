import { ref, toValue, watch, type MaybeRefOrGetter } from 'vue';

import type { IImageObject } from '@/types';

import { useDialogStore } from '@/stores/dialog';

/**
 * The item a list has open in the image dialog. When that item leaves the list (deleted in
 * another tab, or dropped by a history refresh) the dialog closes instead of showing a record
 * that no longer exists.
 */
export function useImageDialogItem(items: MaybeRefOrGetter<readonly IImageObject[]>) {
  const dialogStore = useDialogStore();
  const dialogItem = ref<IImageObject | undefined>();

  function openDialog(item: IImageObject) {
    dialogItem.value = item;
    dialogStore.showImage(item._id);
  }

  function isStillListed(item: IImageObject): boolean {
    // Id-less (unsaved, at-cap) results can't be matched by id, so match them by identity.
    const list = toValue(items);
    return item._id ? list.some((entry) => entry._id === item._id) : list.includes(item);
  }

  watch(
    () => toValue(items),
    () => {
      const open = dialogItem.value;
      if (!open || isStillListed(open)) return;
      if (dialogStore.activeImageId === (open._id ?? null)) dialogStore.hideImage();
      dialogItem.value = undefined;
    },
  );

  return { dialogItem, openDialog };
}
