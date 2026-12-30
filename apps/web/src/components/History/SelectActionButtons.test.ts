import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import CollectionPicker from '@/components/History/CollectionPicker.vue';
import SelectActionButtons from '@/components/History/SelectActionButtons.vue';
import { useAppStore } from '@/stores/app';
import { useCollectionsStore } from '@/stores/collections';
import { useGenerateStore } from '@/stores/generate';
import { useHistoryStore } from '@/stores/history';
import { FeatureType } from '@visual-ai/shared';
import type { IImageObject } from '@/types';
import { bulkDelete, bulkDownload, bulkFavorite } from '@/utils/helpers';

vi.mock('@/utils/helpers', () => ({
  bulkDelete: vi.fn(),
  bulkDownload: vi.fn(),
  bulkFavorite: vi.fn(),
}));

const iconStub = { template: '<i class="fa-stub" />' };

function selected(ids: Array<string | undefined> = ['1', '2']): IImageObject[] {
  return ids.map((id, index) => ({
    _id: id,
    prompt: `Prompt ${index}`,
    featureType: FeatureType.IMAGE,
  })) as IImageObject[];
}

function mountButtons(images = selected()) {
  return mount(SelectActionButtons, {
    props: { selectedImages: images },
    attachTo: document.body,
    global: {
      stubs: { 'font-awesome-icon': iconStub },
    },
  });
}

describe('SelectActionButtons', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
  });

  it('runs bulk download, favorite, and delete', async () => {
    const images = selected();
    const wrapper = mountButtons(images);
    const buttons = wrapper.findAll('button.bulk-btn');

    await buttons[0]!.trigger('click');
    expect(bulkDownload).toHaveBeenCalledWith(images);

    await buttons[1]!.trigger('click');
    expect(bulkFavorite).toHaveBeenCalledWith(images);

    await buttons[buttons.length - 1]!.trigger('click');
    expect(bulkDelete).toHaveBeenCalledWith(images);

    wrapper.unmount();
  });

  it('opens the picker empty state and closes it on a second toggle', async () => {
    const wrapper = mountButtons();

    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    expect(wrapper.text()).toContain('No albums yet');

    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it('loads collections when none are loaded yet', () => {
    const fetchCollections = vi
      .spyOn(useCollectionsStore(), 'fetchCollections')
      .mockResolvedValue(undefined);
    const wrapper = mountButtons();
    expect(fetchCollections).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it('does not open the picker while busy', async () => {
    const generate = useGenerateStore();
    generate.isDeleting = true;
    const wrapper = mountButtons();

    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
    expect(
      wrapper.findAll('button').every((button) => button.attributes('disabled') !== undefined),
    ).toBe(true);

    wrapper.unmount();
  });

  it('adds selected images to a collection and closes the picker', async () => {
    const collections = useCollectionsStore();
    collections.collections = [
      { id: 'c1', name: 'Landscapes', count: 2, coverImageIds: [] } as never,
    ];
    const addImages = vi.spyOn(collections, 'addImages').mockResolvedValue({ id: 'c1' } as never);

    const wrapper = mountButtons();
    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    await wrapper.get('[role="menuitem"]').trigger('click');
    await flushPromises();

    expect(addImages).toHaveBeenCalledWith('c1', ['1', '2']);
    expect(useAppStore().snackbarText).toBe('Added 2 images to “Landscapes”');
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);

    wrapper.unmount();
  });

  it.each([
    [2, '2 images could not be favorited. Please try again.'],
    [0, ''],
  ])('reports %i images that could not be favorited', async (failed, text) => {
    vi.mocked(bulkFavorite).mockResolvedValue(failed);
    const wrapper = mountButtons();

    await wrapper.findAll('button.bulk-btn')[1]!.trigger('click');
    await flushPromises();

    expect(useAppStore().snackbarText).toBe(text);
    wrapper.unmount();
  });

  it('stays locked between the requests of a bulk favorite', async () => {
    const wrapper = mountButtons();
    useHistoryStore().isBulkFavoriting = true;
    await flushPromises();

    expect(wrapper.findAll('button.bulk-btn')[1]!.attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('says when an album add fails and gives focus back to the album', async () => {
    const collections = useCollectionsStore();
    collections.collections = [
      { id: 'c1', name: 'Landscapes', count: 0, coverImageIds: [] } as never,
    ];
    vi.spyOn(collections, 'addImages').mockImplementation(async () => {
      // The request disables the control, which drops its focus.
      (document.activeElement as HTMLElement).blur();
      return null;
    });
    const wrapper = mountButtons();
    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    const album = wrapper.get<HTMLElement>('[role="menuitem"]');
    album.element.focus();
    await album.trigger('click');
    await flushPromises();

    expect(useAppStore().snackbarText).toBe('Could not add to “Landscapes”. Please try again.');
    expect(document.activeElement).toBe(album.element);
    wrapper.unmount();
  });

  it('keeps the picker open when addImages fails and skips work without ids', async () => {
    const collections = useCollectionsStore();
    collections.collections = [
      { id: 'c1', name: 'Landscapes', count: 0, coverImageIds: [] } as never,
    ];
    const addImages = vi.spyOn(collections, 'addImages').mockResolvedValue(null);

    const wrapper = mountButtons(selected([undefined]));
    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    await wrapper.get('[role="menuitem"]').trigger('click');
    await flushPromises();

    expect(addImages).not.toHaveBeenCalled();
    expect(wrapper.find('[role="menu"]').exists()).toBe(true);

    wrapper.unmount();
  });

  it('closes the picker on outside click and covers createAndAdd via the instance', async () => {
    const collections = useCollectionsStore();
    const createCollection = vi.spyOn(collections, 'createCollection').mockResolvedValue(null);
    const addImages = vi.spyOn(collections, 'addImages').mockResolvedValue({ id: 'c2' } as never);

    const wrapper = mountButtons();
    await wrapper.get('[aria-haspopup="menu"]').trigger('click');
    expect(wrapper.find('[role="menu"]').exists()).toBe(true);

    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await flushPromises();

    const vm = wrapper.getComponent(CollectionPicker).vm as unknown as {
      createAndAdd: () => Promise<void>;
      addToCollection: (id: string) => Promise<void>;
      newName: string;
    };

    vm.newName = '   ';
    await vm.createAndAdd();
    expect(createCollection).not.toHaveBeenCalled();

    const generate = useGenerateStore();
    generate.isFavoriting = true;
    await flushPromises();
    vm.newName = 'Studio';
    await vm.createAndAdd();
    expect(createCollection).not.toHaveBeenCalled();
    generate.isFavoriting = false;
    await flushPromises();

    vm.newName = 'Studio';
    await vm.createAndAdd();
    expect(createCollection).toHaveBeenCalledWith('Studio');
    expect(useAppStore().snackbarText).toBe('Could not create “Studio”. Please try again.');
    expect(addImages).not.toHaveBeenCalled();

    createCollection.mockResolvedValue({ id: 'c2', name: 'Studio' } as never);
    vm.newName = 'Studio';
    await vm.createAndAdd();
    expect(addImages).toHaveBeenCalledWith('c2', ['1', '2']);

    wrapper.unmount();
  });
});
