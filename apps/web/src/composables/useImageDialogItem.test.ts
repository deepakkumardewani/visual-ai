import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { nextTick, ref, toRaw } from 'vue';

import { useImageDialogItem } from '@/composables/useImageDialogItem';
import { useDialogStore } from '@/stores/dialog';
import { FeatureType, type IImageObject } from '@/types';

function record(id?: string): IImageObject {
  return {
    _id: id,
    userId: 'user-1',
    prompt: 'A lake',
    featureType: FeatureType.IMAGE,
    images: [],
  } as unknown as IImageObject;
}

describe('useImageDialogItem', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('opens the dialog on the chosen item', () => {
    const item = record('a');
    const { dialogItem, openDialog } = useImageDialogItem(ref([item]));

    openDialog(item);

    expect(toRaw(dialogItem.value)).toBe(item);
    expect(useDialogStore().showImageDialog).toBe(true);
    expect(useDialogStore().activeImageId).toBe('a');
  });

  it('closes the dialog when the open item is removed from the list', async () => {
    const open = record('a');
    const list = ref([open, record('b')]);
    const { dialogItem, openDialog } = useImageDialogItem(list);
    openDialog(open);

    list.value = [record('b')];
    await nextTick();

    expect(dialogItem.value).toBeUndefined();
    expect(useDialogStore().showImageDialog).toBe(false);
  });

  it('stays open when the list refreshes with a new copy of the same item', async () => {
    const list = ref([record('a')]);
    const { dialogItem, openDialog } = useImageDialogItem(list);
    openDialog(list.value[0]);

    list.value = [record('a'), record('c')];
    await nextTick();

    expect(dialogItem.value?._id).toBe('a');
    expect(useDialogStore().showImageDialog).toBe(true);
  });

  it('leaves another dialog alone when a stale item disappears', async () => {
    const stale = record('a');
    const list = ref([stale, record('b')]);
    const { dialogItem, openDialog } = useImageDialogItem(list);
    openDialog(stale);
    useDialogStore().showImage('b');

    list.value = [record('b')];
    await nextTick();

    expect(dialogItem.value).toBeUndefined();
    expect(useDialogStore().activeImageId).toBe('b');
  });

  it('matches an id-less (unsaved) result by identity', async () => {
    const unsaved = record();
    const list = ref([unsaved]);
    const { dialogItem, openDialog } = useImageDialogItem(list);
    openDialog(unsaved);

    list.value = [unsaved, record('b')];
    await nextTick();
    expect(toRaw(dialogItem.value)).toBe(unsaved);

    list.value = [record('b')];
    await nextTick();
    expect(dialogItem.value).toBeUndefined();
  });
});
