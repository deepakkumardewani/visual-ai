import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import History from '@/components/History/History.vue';
import { useCollectionsStore } from '@/stores/collections';
import { useDialogStore } from '@/stores/dialog';
import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';
import { makeImageObject as makeItem } from '@/test/imageFixtures';
import { FeatureType } from '@visual-ai/shared';
import type { IImageObject } from '@/types';
import { APP_SURFACE } from '@/utils/dashboardRoutes';

vi.mock('vue-clerk', () => ({
  useUser: () => ({ isSignedIn: { value: false }, user: { value: null } }),
  useAuth: () => ({ getToken: vi.fn() }),
}));

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn() }),
    useRoute: () => ({ query: {}, params: {} }),
  };
});

const focusSearch = vi.fn();

const iconStub = { template: '<i class="fa-stub" />' };

function historyStubs() {
  return {
    CollectionsStrip: { template: '<div class="collections-stub" />' },
    Filter: {
      template: '<div class="filter-stub" />',
      methods: { focusSearch },
    },
    ImageActionButtons: { template: '<div class="actions-stub" />' },
    SelectActionButtons: { template: '<div class="bulk-stub" />' },
    FeatureIcon: { template: '<div class="feature-stub" />' },
    ImageDialog: { template: '<div class="dialog-stub" />' },
    'font-awesome-icon': iconStub,
    RouterLink: {
      props: ['to'],
      template: '<a :data-route="to.name"><slot /></a>',
    },
  };
}

function seedHistory(items: IImageObject[]) {
  useUserStore().history = items;
}

function mountHistory(props: { isFavorites?: boolean; embedded?: boolean } = {}) {
  return mount(History, {
    props,
    global: { stubs: historyStubs() },
  });
}

describe('History', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useUserStore().isReady = true;
    focusSearch.mockReset();
    // The pane loads media on mount; tests drive the store state instead of the network.
    vi.spyOn(useHistoryStore(), 'loadMedia').mockResolvedValue();
    // Tiles build Cloudinary URLs; root `bun run test` does not load .env.local.
    vi.stubEnv('VITE_CLOUDINARY_BASE_URL', 'https://res.cloudinary.com/demo/image/upload');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('shows the quiet loading placeholder only while the first load has nothing yet', async () => {
    seedHistory([]);
    useHistoryStore().isMediaLoading = true;
    const wrapper = mountHistory();
    expect(wrapper.find('[data-testid="library-loading"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(false);

    seedHistory([makeItem()]);
    await flushPromises();
    expect(wrapper.find('[data-testid="library-loading"]').exists()).toBe(false);
    expect(wrapper.find('.asset-tile').exists()).toBe(true);
  });

  it('shows the load error with Try again and no list when the library fails to load', async () => {
    seedHistory([makeItem()]);
    const historyStore = useHistoryStore();
    historyStore.mediaLoadFailed = true;
    const wrapper = mountHistory();
    expect(wrapper.text()).toContain('Your library didn’t load.');
    expect(wrapper.find('.asset-tile').exists()).toBe(false);

    await wrapper.find('[data-testid="studio-error-state"] button').trigger('click');
    expect(historyStore.loadMedia).toHaveBeenCalled();
  });

  describe('controls that leave when used', () => {
    function mountAttached() {
      const wrapper = mount(History, {
        global: { stubs: historyStubs() },
        attachTo: document.body,
      });
      return {
        wrapper,
        scroller: () => wrapper.get('.history-scroll').element,
      };
    }

    it('keeps focus in the panel after Try again', async () => {
      const historyStore = useHistoryStore();
      historyStore.mediaLoadFailed = true;
      vi.mocked(historyStore.loadMedia).mockImplementation(async () => {
        historyStore.mediaLoadFailed = false;
      });
      const { wrapper, scroller } = mountAttached();
      historyStore.mediaLoadFailed = true;
      await flushPromises();
      const retry = wrapper.get('[data-testid="studio-error-state"] button');
      (retry.element as HTMLElement).focus();
      await retry.trigger('click');
      expect(wrapper.find('[data-testid="studio-error-state"]').exists()).toBe(false);
      expect(document.activeElement).toBe(scroller());
      wrapper.unmount();
    });

    it('keeps focus in the panel after Clear selection', async () => {
      seedHistory([makeItem()]);
      const { wrapper, scroller } = mountAttached();
      await wrapper.get('[aria-label="Select image"]').trigger('click');
      const clear = wrapper.get('[aria-label="Clear selection"]');
      (clear.element as HTMLElement).focus();
      await clear.trigger('click');
      expect(document.activeElement).toBe(scroller());
      wrapper.unmount();
    });

    it('keeps focus in the panel when a bulk action clears the selection', async () => {
      seedHistory([makeItem()]);
      const { wrapper, scroller } = mountAttached();
      await wrapper.get('[aria-label="Select image"]').trigger('click');
      (wrapper.get('[aria-label="Clear selection"]').element as HTMLElement).focus();
      useHistoryStore().isBulkFavoriting = true;
      await flushPromises();
      expect(document.activeElement).toBe(scroller());
      wrapper.unmount();
    });
  });

  it('keys the panel fade on the state, not on the items or the typing', async () => {
    seedHistory([makeItem({ _id: 'a', prompt: 'First' })]);
    const wrapper = mountHistory();
    const panel = () => wrapper.get('[data-testid="history-panel"]');
    const listPanel = panel().element;
    expect(panel().attributes('data-state')).toBe('list');
    seedHistory([makeItem({ _id: 'a', prompt: 'First' }), makeItem({ _id: 'b', prompt: 'Two' })]);
    await flushPromises();
    expect(panel().element).toBe(listPanel);
    useHistoryStore().searchQuery = 'zzz';
    await flushPromises();
    expect(panel().attributes('data-state')).toBe('no-results');
    expect(panel().element).not.toBe(listPanel);
  });

  it.each([{ isFavorites: false }, { isFavorites: true }])(
    'waits for the profile, which carries the images, before calling it empty (%o)',
    async (props) => {
      const userStore = useUserStore();
      userStore.isReady = false;
      const wrapper = mountHistory(props);
      expect(wrapper.find('[data-testid="library-loading"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(false);

      userStore.isReady = true;
      await flushPromises();
      expect(wrapper.find('[data-testid="library-loading"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(true);
    },
  );

  it('keeps the load error, not the empty shelf, when a library with no items fails', () => {
    useHistoryStore().mediaLoadFailed = true;
    const wrapper = mountHistory();
    expect(wrapper.find('[data-testid="studio-error-state"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(false);
  });

  it('keeps the plain message when a collection is still selected and nothing is left', () => {
    useCollectionsStore().selectedCollectionId = 'c1';
    const wrapper = mountHistory();
    expect(wrapper.text()).toContain('Nothing here yet');
    expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(false);
  });

  it('shows the empty shelf without a toolbar when there is no history', () => {
    seedHistory([]);
    const wrapper = mountHistory();
    expect(wrapper.get('[data-testid="library-empty"]').text()).toContain(
      'Nothing on the shelf yet.',
    );
    expect(wrapper.get('[data-testid="library-empty-action"]').attributes('data-route')).toBe(
      APP_SURFACE.CREATE,
    );
    expect(wrapper.text()).not.toContain('Nothing here yet');
    expect(wrapper.find('.history-toolbar').exists()).toBe(false);
    expect(wrapper.find('.collections-stub').exists()).toBe(false);
  });

  it('renders the title in both standalone and embedded mode, and shows Favorites', async () => {
    seedHistory([makeItem()]);
    const wrapper = mountHistory();
    expect(wrapper.text()).toContain('Assets');
    expect(wrapper.find('.collections-stub').exists()).toBe(true);

    await wrapper.setProps({ embedded: true });
    expect(wrapper.find('.history-toolbar__title').text()).toBe('Assets');

    await wrapper.setProps({ embedded: false, isFavorites: true });
    expect(wrapper.text()).toContain('Favorites');
    expect(wrapper.find('.collections-stub').exists()).toBe(false);
  });

  it('shows the library empty treatment, not a dashed card, when nothing is favorited', () => {
    seedHistory([makeItem({ isFavorite: false })]);
    const wrapper = mountHistory({ isFavorites: true });
    const empty = wrapper.get('[data-testid="library-empty"]');
    expect(empty.text()).toContain('Favorites');
    expect(empty.text()).toContain('Nothing kept here yet.');
    expect(wrapper.get('[data-testid="library-empty-action"]').attributes('data-route')).toBe(
      APP_SURFACE.CREATE,
    );
    expect(wrapper.find('.no-favorites').exists()).toBe(false);
  });

  it('offers Clear search when a search hides every favorite', async () => {
    seedHistory([makeItem({ isFavorite: true, prompt: 'A fox in neon rain' })]);
    const history = useHistoryStore();
    history.searchQuery = 'whale';
    const wrapper = mountHistory({ isFavorites: true });
    await flushPromises();
    expect(wrapper.get('[data-testid="library-no-results"] h2').text()).toBe(
      'Nothing matches “whale”',
    );
    await wrapper.get('[data-testid="library-clear-search"]').trigger('click');
    await flushPromises();
    expect(history.searchQuery).toBe('');
    expect(focusSearch).toHaveBeenCalledTimes(1);
    expect(wrapper.findAll('.asset-tile')).toHaveLength(1);
  });

  describe('with a collection still selected in Assets', () => {
    function selectAlbumWithout() {
      const collections = useCollectionsStore();
      collections.collections = [
        { id: 'album', name: 'Album', count: 1, imageIds: ['other'] } as never,
      ];
      collections.selectedCollectionId = 'album';
    }

    it('still lists every favorite, since Favorites has no collection picker', () => {
      seedHistory([makeItem({ isFavorite: true })]);
      selectAlbumWithout();
      const wrapper = mountHistory({ isFavorites: true });
      expect(wrapper.findAll('.asset-tile')).toHaveLength(1);
      expect(wrapper.text()).not.toContain('is empty');
    });

    it('offers Clear search in Favorites when a search hides every favorite', () => {
      seedHistory([makeItem({ isFavorite: true, prompt: 'A fox in neon rain' })]);
      selectAlbumWithout();
      useHistoryStore().searchQuery = 'whale';
      const wrapper = mountHistory({ isFavorites: true });
      expect(wrapper.find('[data-testid="library-no-results"]').exists()).toBe(true);
      expect(wrapper.find('[data-testid="library-clear-search"]').exists()).toBe(true);
      expect(wrapper.text()).not.toContain('Album is empty');
    });

    it('calls the collection empty in Assets only when no search or type filter is on', async () => {
      seedHistory([makeItem()]);
      selectAlbumWithout();
      const wrapper = mountHistory();
      expect(wrapper.text()).toContain('Album is empty');

      useHistoryStore().searchQuery = 'whale';
      await flushPromises();
      expect(wrapper.text()).not.toContain('Album is empty');
      expect(wrapper.find('[data-testid="library-clear-search"]').exists()).toBe(true);
    });
  });

  it('names the type filter when it alone hides every favorite', async () => {
    seedHistory([makeItem({ isFavorite: true, featureType: FeatureType.IMAGE })]);
    useHistoryStore().selectedFeatureTypes = ['upscale'];
    const wrapper = mountHistory({ isFavorites: true });
    await flushPromises();
    expect(wrapper.get('[data-testid="library-no-results"] h2').text()).toBe(
      'No favorites fit these filters',
    );
    expect(wrapper.find('[data-testid="library-clear-search"]').exists()).toBe(false);
  });

  it('filters by feature, search, favorites, and collection membership', async () => {
    seedHistory([
      makeItem({
        _id: 'fox',
        prompt: 'A fox in neon rain',
        featureType: FeatureType.IMAGE,
        isFavorite: true,
      }),
      makeItem({
        _id: 'cat',
        prompt: 'A cat on a windowsill',
        featureType: FeatureType.UPSCALE,
        isFavorite: false,
        createdAt: new Date('2026-01-01T10:00:00.000Z'),
      }),
    ]);
    const history = useHistoryStore();
    const collections = useCollectionsStore();
    const wrapper = mountHistory();
    expect(wrapper.findAll('.asset-tile')).toHaveLength(2);

    history.selectedFeatureTypes = ['upscale'];
    await flushPromises();
    expect(wrapper.findAll('.asset-tile')).toHaveLength(1);
    expect(wrapper.get('img').attributes('alt')).toContain('A cat');

    history.selectedFeatureTypes = [];
    history.searchQuery = 'fox';
    await flushPromises();
    expect(wrapper.findAll('.asset-tile')).toHaveLength(1);

    history.searchQuery = '   ';
    await wrapper.setProps({ isFavorites: true });
    await flushPromises();
    expect(wrapper.findAll('.asset-tile')).toHaveLength(1);

    await wrapper.setProps({ isFavorites: false });
    collections.collections = [
      { id: 'album', name: 'Album', count: 1, imageIds: ['fox'] } as never,
    ];
    collections.selectedCollectionId = 'album';
    await flushPromises();
    expect(wrapper.findAll('.asset-tile')).toHaveLength(1);

    collections.selectedCollectionId = 'missing';
    await flushPromises();
    expect(wrapper.findAll('.asset-tile')).toHaveLength(0);
    expect(wrapper.text()).toContain('this collection is empty');

    collections.selectedCollectionId = null;
    history.searchQuery = 'no-such-prompt';
    await flushPromises();
    expect(wrapper.get('[data-testid="library-no-results"] h2').text()).toBe(
      'Nothing matches “no-such-prompt”',
    );
    // This panel does not search lyrics, so the message must not claim it does.
    expect(wrapper.get('[data-testid="library-no-results"]').text()).toContain(
      'No items have that in the titles or prompts.',
    );
    await wrapper.get('[data-testid="library-clear-search"]').trigger('click');
    await flushPromises();
    expect(wrapper.findAll('.asset-tile')).toHaveLength(2);
  });

  it('selects and deselects tiles, group-selects, and clears the selection', async () => {
    seedHistory([
      makeItem({ _id: 'a', prompt: 'First' }),
      makeItem({
        _id: 'b',
        prompt: 'Second',
        createdAt: new Date('2026-01-02T11:00:00.000Z'),
      }),
    ]);
    const wrapper = mountHistory();

    await wrapper.get('[aria-label="Select image"]').trigger('click');
    expect(wrapper.text()).toContain('1 selected');
    expect(wrapper.find('.bulk-stub').exists()).toBe(true);

    await wrapper.get('[aria-label="Deselect image"]').trigger('click');
    expect(wrapper.text()).not.toContain('selected');

    const groupLabel = wrapper.find('[aria-label^="Select all in"]');
    await groupLabel.trigger('click');
    expect(wrapper.text()).toContain('2 selected');

    await groupLabel.trigger('click');
    expect(wrapper.text()).not.toContain('selected');

    await wrapper.get('[aria-label="Select image"]').trigger('click');
    await wrapper.get('[aria-label="Clear selection"]').trigger('click');
    expect(wrapper.text()).not.toContain('selected');
  });

  it('opens the image dialog unless a bulk action is busy', async () => {
    seedHistory([makeItem()]);
    const dialog = useDialogStore();
    const history = useHistoryStore();
    const wrapper = mountHistory();

    await wrapper.get('.asset-tile').trigger('click');
    expect(dialog.showImageDialog).toBe(true);
    expect(dialog.activeImageId).toBe('one');

    dialog.hideImage();
    history.isBulkDeleting = true;
    await wrapper.get('.asset-tile').trigger('click');
    expect(dialog.showImageDialog).toBe(false);

    await wrapper.get('[aria-label="Select image"]').trigger('click');
    expect(wrapper.text()).not.toContain('selected');

    await wrapper.find('[aria-label^="Select all in"]').trigger('click');
    expect(wrapper.text()).not.toContain('selected');
  });

  it('clears the current selection when a bulk flag turns on', async () => {
    seedHistory([makeItem()]);
    const history = useHistoryStore();
    const wrapper = mountHistory();

    await wrapper.get('[aria-label="Select image"]').trigger('click');
    expect(wrapper.text()).toContain('1 selected');

    history.isBulkFavoriting = true;
    await flushPromises();
    expect(wrapper.text()).not.toContain('selected');

    history.isBulkFavoriting = false;
    await wrapper.get('[aria-label="Select image"]').trigger('click');
    history.isBulkDownloading = true;
    await flushPromises();
    expect(wrapper.text()).not.toContain('selected');
  });

  it('builds Cloudinary and fallback image URLs and stacks multiple images', async () => {
    seedHistory([
      makeItem({
        _id: 'cloud',
        images: [{ aiImagePublicId: 'pub/fox' }],
      }),
      makeItem({
        _id: 'enhanced',
        prompt: undefined,
        featureType: FeatureType.UPSCALE,
        createdAt: new Date('2026-01-03T10:00:00.000Z'),
        images: [{ enhancedPublicId: 'enh/old' }],
      }),
      makeItem({
        _id: 'raw',
        createdAt: new Date('2026-01-04T10:00:00.000Z'),
        images: [{ aiImageUrl: 'https://cdn.example.com/raw.jpg' }],
      }),
      makeItem({
        _id: 'enhanced-url',
        createdAt: new Date('2026-01-05T10:00:00.000Z'),
        images: [{ enhancedImageUrl: 'https://cdn.example.com/enh.jpg' }],
      }),
      makeItem({
        _id: 'empty',
        createdAt: new Date('2026-01-06T10:00:00.000Z'),
        images: [{}],
      }),
      makeItem({
        _id: 'stack',
        createdAt: new Date('2026-01-07T10:00:00.000Z'),
        images: [
          { aiImageUrl: 'https://cdn.example.com/1.jpg' },
          { aiImageUrl: 'https://cdn.example.com/2.jpg' },
          { aiImageUrl: 'https://cdn.example.com/3.jpg' },
        ],
      }),
    ]);

    const wrapper = mountHistory();
    const srcs = wrapper.findAll('img').map((img) => img.attributes('src') ?? '');
    expect(srcs.some((src) => src.includes('pub/fox') || src.includes('q_auto,f_auto'))).toBe(true);
    expect(srcs).toContain('https://cdn.example.com/raw.jpg');
    expect(srcs).toContain('https://cdn.example.com/enh.jpg');
    expect(wrapper.find('.multi-image-stack').exists()).toBe(true);
    expect(wrapper.findAll('.multi-image-stack img')).toHaveLength(3);

    const alts = wrapper.findAll('img').map((img) => img.attributes('alt') ?? '');
    expect(alts).toContain('upscale');
    // The image-less entry keeps its tile as a placeholder instead of a broken <img>.
    expect(wrapper.findAll('[data-testid="image-placeholder"]')).toHaveLength(1);
  });

  it('serves a stored Cloudinary URL from its own cloud and placeholders a broken tile', async () => {
    const storedUrl = 'https://res.cloudinary.com/other-cloud/image/upload/v1/pub/owl.jpg';
    seedHistory([
      makeItem({
        _id: 'owl',
        images: [{ aiImageUrl: storedUrl, aiImagePublicId: 'pub/owl' }],
      }),
    ]);

    const wrapper = mountHistory();
    const img = wrapper.get('.asset-tile img');
    expect(img.attributes('src')).toContain('res.cloudinary.com/other-cloud/');

    await img.trigger('error');
    expect(wrapper.find('.asset-tile img').exists()).toBe(false);
    expect(wrapper.find('.asset-tile [data-testid="image-placeholder"]').exists()).toBe(true);
  });
});
