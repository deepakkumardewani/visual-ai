import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { h, nextTick, reactive } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import { useAppStore } from '@/stores/app';
import { useHistoryStore } from '@/stores/history';
import { usePlayerStore } from '@/stores/player';
import { useUserStore } from '@/stores/user';
import { makeImageObject } from '@/test/imageFixtures';

import LibraryView from './LibraryView.vue';
import { presetChipOf, toVisualAsset } from './libraryView';

const authState = reactive({ isSignedIn: true });
const handoffOpen = vi.fn();
const openEditor = vi.fn();

vi.mock('@/stores/flags', async () => (await import('@/test/flagsMock')).flagsModule);
vi.mock('@/stores/auth', () => ({ useAuthStore: () => authState }));
const imageHelpers = vi.hoisted(() => ({
  toggleImageFavorite: vi.fn(),
  deleteImageObject: vi.fn(),
}));
vi.mock('@/utils/helpers', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/helpers')>()),
  ...imageHelpers,
}));
vi.mock('@/composables/useStudioHandoff', () => ({
  useStudioHandoff: () => ({ open: handoffOpen }),
}));
vi.mock('@/utils/peaks', () => ({
  cachedPeaks: vi.fn(() => null),
  placeholderPeaks: vi.fn(() => [0.5, 0.5, 0.5]),
}));

const DetailPanelStub = {
  name: 'TrackDetailPanel',
  props: ['asset', 'queue'],
  emits: ['close', 'more', 'action'],
  setup(_props: unknown, { expose }: { expose: (api: object) => void }) {
    expose({ openEditor });
    return () => h('div', { 'data-testid': 'detail-panel' });
  },
};
const RowMenuStub = {
  name: 'RowMenu',
  props: ['asset', 'anchor', 'open'],
  emits: ['action', 'handoff', 'update:open'],
  template: '<div data-testid="row-menu" />',
};
const AppModalStub = {
  name: 'AppModal',
  props: ['open'],
  emits: ['close'],
  template:
    '<div v-if="open" data-testid="modal"><slot name="title" /><slot /><slot name="actions" /></div>',
};

let counter = 0;
function makeAudio(overrides: Partial<MediaAssetDto> = {}): MediaAssetDto {
  counter += 1;
  return {
    id: `lib-audio-${counter}`,
    type: 'audio',
    feature: 'music',
    modelKey: 'm',
    title: `Audio ${counter}`,
    url: `https://cdn.test/a${counter}.mp3`,
    prompt: 'ambient',
    creditsCharged: 1,
    saved: true,
    createdAt: '2020-01-01T00:00:00.000Z',
    ...overrides,
  } as MediaAssetDto;
}
function makeVisual(overrides: Partial<MediaAssetDto> = {}): MediaAssetDto {
  return makeAudio({
    type: 'video',
    feature: 'text-to-video' as never,
    posterUrl: 'p.jpg',
    ...overrides,
  });
}

function seed(assets: MediaAssetDto[]) {
  useHistoryStore().mediaAssets = assets;
}

function mountView(props: Record<string, unknown> = {}) {
  return mount(LibraryView, {
    props,
    slots: { tabs: '<div data-testid="tabs-slot" />' },
    global: {
      stubs: {
        TrackDetailPanel: DetailPanelStub,
        RowMenu: RowMenuStub,
        AppModal: AppModalStub,
        WaveformStrip: true,
        CoverArt: true,
        SafeImage: true,
        LibraryEmpty: false,
      },
    },
  });
}

describe('LibraryView helpers', () => {
  // Print URLs are built from the Cloudinary base; root `bun run test` does not load .env.local.
  beforeEach(() => {
    vi.stubEnv('VITE_CLOUDINARY_BASE_URL', 'https://res.cloudinary.test/demo/image/upload');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('presetChipOf maps a pinned type to its chip and a custom list to null', () => {
    expect(presetChipOf('image')).toBe('images');
    expect(presetChipOf('song')).toBe('songs');
    expect(presetChipOf('all')).toBe('all');
    expect(presetChipOf(['music', 'song'])).toBeNull();
  });

  it('toVisualAsset passes media through and turns legacy images into prints', () => {
    const media = makeVisual();
    expect(toVisualAsset({ kind: 'media', item: media })).toBe(media);
    const image = makeImageObject({ _id: 'img-1', prompt: 'a cat', isFavorite: true });
    const print = toVisualAsset({ kind: 'image', item: image });
    expect(print).toMatchObject({
      id: 'img-1',
      type: 'image',
      title: 'a cat',
      prompt: 'a cat',
      saved: true,
      favorite: true,
      creditsCharged: 0,
    });
    expect(print.url).toMatch(/^https:\/\/res\.cloudinary\.test\//);
  });

  it('toVisualAsset falls back to the image name or prompt for the id and dates', () => {
    const named = toVisualAsset({
      kind: 'image',
      item: makeImageObject({ _id: undefined, createdAt: '2024-05-05T00:00:00.000Z' }),
    });
    expect(named.id).toBe('test-image');
    expect(named.createdAt).toBe('2024-05-05T00:00:00.000Z');
    const bare = toVisualAsset({
      kind: 'image',
      item: makeImageObject({ _id: undefined, images: [], modelName: undefined }),
    });
    expect(bare.id).toBe(bare.prompt);
    expect(bare.modelKey).toBe('');
    expect(bare.favorite).toBe(false);
  });
});

describe('LibraryView', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    authState.isSignedIn = true;
    handoffOpen.mockReset();
    openEditor.mockReset();
    const history = useHistoryStore();
    vi.spyOn(history, 'loadMedia').mockResolvedValue();
    useUserStore().history = [];
  });

  it('loads media on mount when signed in with nothing loaded', () => {
    mountView();
    expect(useHistoryStore().loadMedia).toHaveBeenCalledTimes(1);
  });

  it('does not load for signed-out visitors, then loads once they sign in', async () => {
    authState.isSignedIn = false;
    mountView();
    expect(useHistoryStore().loadMedia).not.toHaveBeenCalled();
    authState.isSignedIn = true;
    await nextTick();
    expect(useHistoryStore().loadMedia).toHaveBeenCalledTimes(1);
  });

  it('does not reload when media is already loaded', () => {
    seed([makeAudio()]);
    mountView();
    expect(useHistoryStore().loadMedia).not.toHaveBeenCalled();
  });

  it('shows the loading state only while the first load has nothing', async () => {
    useHistoryStore().isMediaLoading = true;
    const wrapper = mountView();
    expect(wrapper.attributes('data-state')).toBe('loading');
    expect(wrapper.find('[data-testid="library-loading"]').exists()).toBe(true);
    seed([makeAudio()]);
    await nextTick();
    expect(wrapper.attributes('data-state')).toBe('list');
  });

  it('shows the error with Try again and no list when loading failed', async () => {
    seed([makeAudio()]);
    useHistoryStore().mediaLoadFailed = true;
    const wrapper = mountView();
    expect(wrapper.attributes('data-state')).toBe('error');
    expect(wrapper.find('[data-testid="track-row"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="library-count"]').exists()).toBe(false);
    await wrapper.get('[data-testid="studio-error-action"]').trigger('click');
    expect(useHistoryStore().loadMedia).toHaveBeenCalledTimes(1);
  });

  it('shows the per-tab empty state when there is nothing', () => {
    const wrapper = mountView();
    expect(wrapper.attributes('data-state')).toBe('empty');
    expect(wrapper.find('[data-testid="library-empty"]').exists()).toBe(true);
  });

  it('lists audio as rows and visuals as a grid, with the count', () => {
    seed([makeAudio(), makeAudio(), makeVisual()]);
    const wrapper = mountView({ title: 'Your stuff' });
    expect(wrapper.attributes('data-state')).toBe('list');
    expect(wrapper.findAll('[data-testid="track-row"]')).toHaveLength(2);
    expect(wrapper.findAll('[data-testid="visual-grid-print"]')).toHaveLength(1);
    expect(wrapper.get('[data-testid="library-count"]').text()).toBe('3');
    expect(wrapper.find('ul[aria-label="Your stuff"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="tabs-slot"]').exists()).toBe(true);
  });

  it('hides the tab slot with hideTypeTabs or a studio preset', () => {
    seed([makeAudio()]);
    expect(mountView({ hideTypeTabs: true }).find('[data-testid="tabs-slot"]').exists()).toBe(
      false,
    );
    expect(mountView({ preset: 'music' }).find('[data-testid="tabs-slot"]').exists()).toBe(false);
  });

  it('merges legacy image history into the grid', () => {
    useUserStore().history = [makeImageObject({ _id: 'legacy-1' })];
    const wrapper = mountView();
    expect(wrapper.get('[data-testid="visual-grid-print"]').attributes('data-asset-id')).toBe(
      'legacy-1',
    );
  });

  it('hides items whose surface is switched off', async () => {
    const flags = await import('@/test/flagsMock');
    seed([makeAudio({ feature: FeatureType.SONG })]);
    flags.setFlags('none');
    try {
      const wrapper = mountView();
      expect(wrapper.attributes('data-state')).toBe('empty');
    } finally {
      flags.setFlags('all');
    }
  });

  it('filters by search and offers to clear it from the no-results state', async () => {
    vi.useFakeTimers();
    try {
      seed([makeAudio({ title: 'Sunrise' }), makeAudio({ title: 'Moonlight', prompt: 'night' })]);
      const wrapper = mountView();
      await wrapper.get('[data-testid="library-search"]').setValue('sunrise');
      await vi.advanceTimersByTimeAsync(300);
      expect(wrapper.findAll('[data-testid="track-row"]')).toHaveLength(1);
      expect(wrapper.get('[data-testid="library-count"]').text()).toBe('2');

      await wrapper.get('[data-testid="library-search"]').setValue('zzzz');
      await vi.advanceTimersByTimeAsync(300);
      expect(wrapper.attributes('data-state')).toBe('no-results');

      await wrapper.get('[data-testid="library-clear-search"]').trigger('click');
      await vi.advanceTimersByTimeAsync(300);
      expect(wrapper.attributes('data-state')).toBe('list');
      expect(
        (wrapper.get('[data-testid="library-search"]').element as HTMLInputElement).value,
      ).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears the search with the field button and only shows it when there is text', async () => {
    seed([makeAudio()]);
    const wrapper = mountView();
    expect(wrapper.find('[data-testid="library-search-clear"]').exists()).toBe(false);
    await wrapper.get('[data-testid="library-search"]').setValue('abc');
    await wrapper.get('[data-testid="library-search-clear"]').trigger('click');
    expect((wrapper.get('[data-testid="library-search"]').element as HTMLInputElement).value).toBe(
      '',
    );
  });

  it('sorts via the select', async () => {
    seed([makeAudio({ title: 'B' }), makeAudio({ title: 'A' })]);
    const wrapper = mountView();
    const select = wrapper.get('[data-testid="library-sort"]');
    expect(wrapper.findAll('option').map((option) => option.text())).toContain('Title A-Z');
    await select.setValue('title');
    const titles = wrapper.findAll('[data-testid="track-row-title"]').map((title) => title.text());
    expect(titles).toEqual(['A', 'B']);
  });

  it('favorites a row through the store', async () => {
    const asset = makeAudio();
    seed([asset]);
    const favorite = vi.spyOn(useHistoryStore(), 'favoriteMedia').mockResolvedValue(true);
    const wrapper = mountView();
    await wrapper.get('[data-testid="track-row-favorite"]').trigger('click');
    expect(favorite).toHaveBeenCalledWith(asset.id, true);
  });

  it('favorites a print through the store', async () => {
    const print = makeVisual({ favorite: true });
    seed([print]);
    const favorite = vi.spyOn(useHistoryStore(), 'favoriteMedia').mockResolvedValue(true);
    const wrapper = mountView();
    await wrapper.get('[data-testid="visual-grid-favorite"]').trigger('click');
    expect(favorite).toHaveBeenCalledWith(print.id, false);
  });

  it('emits open for a print', async () => {
    const print = makeVisual();
    seed([print]);
    const wrapper = mountView();
    await wrapper.get('[data-testid="visual-grid-print"] button').trigger('click');
    expect(wrapper.emitted('open')![0]).toEqual([print]);
  });

  describe('detail panel', () => {
    it('toggles the panel from the title, closes it and restores focus to the opener', async () => {
      const asset = makeAudio();
      seed([asset]);
      const wrapper = mountView();
      const title = wrapper.get('[data-testid="track-row-title"]');
      await title.trigger('click');
      expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(true);
      expect(title.attributes('aria-expanded')).toBe('true');

      await title.trigger('click');
      expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(false);

      await title.trigger('click');
      const focus = vi.spyOn(title.element as HTMLElement, 'focus');
      wrapper.getComponent(DetailPanelStub).vm.$emit('close');
      await flushPromises();
      expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(false);
      expect(focus).toHaveBeenCalled();
    });

    it('closes the panel when a filter hides its track', async () => {
      vi.useFakeTimers();
      try {
        seed([makeAudio({ title: 'Keep' }), makeAudio({ title: 'Gone' })]);
        const wrapper = mountView();
        const gone = wrapper
          .findAll('[data-testid="track-row-title"]')
          .find((title) => title.text() === 'Gone')!;
        await gone.trigger('click');
        expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(true);
        await wrapper.get('[data-testid="library-search"]').setValue('keep');
        await vi.advanceTimersByTimeAsync(300);
        expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(false);
      } finally {
        vi.useRealTimers();
      }
    });

    it('opens a song panel too', async () => {
      seed([makeAudio({ feature: FeatureType.SONG })]);
      const wrapper = mountView();
      await wrapper.get('[data-testid="track-row-title"]').trigger('click');
      expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(true);
    });
  });

  describe('row menu', () => {
    async function openMenuFor(asset: MediaAssetDto) {
      seed([asset]);
      const wrapper = mountView();
      await wrapper.get('[data-testid="track-row-more"]').trigger('click');
      return wrapper;
    }

    it('opens the menu for the clicked row', async () => {
      const asset = makeAudio();
      const wrapper = await openMenuFor(asset);
      const menu = wrapper.getComponent(RowMenuStub);
      expect(menu.props('asset')).toEqual(asset);
      expect(menu.props('open')).toBe(true);
    });

    it('opens the menu from a print and the detail panel', async () => {
      seed([makeAudio(), makeVisual()]);
      const wrapper = mountView();
      await wrapper.get('[data-testid="visual-grid-more"]').trigger('click');
      expect(wrapper.findComponent(RowMenuStub).exists()).toBe(true);
      await wrapper.get('[data-testid="track-row-title"]').trigger('click');
      wrapper.getComponent(DetailPanelStub).vm.$emit('more', makeAudio(), document.body);
      await nextTick();
      expect(wrapper.getComponent(RowMenuStub).props('anchor')).toBe(document.body);
    });

    it('follows the menu closing itself', async () => {
      const wrapper = await openMenuFor(makeAudio());
      const menu = wrapper.getComponent(RowMenuStub);
      menu.vm.$emit('update:open', false);
      await nextTick();
      expect(menu.props('open')).toBe(false);
    });

    it('plays through the player', async () => {
      const asset = makeAudio();
      const play = vi.spyOn(usePlayerStore(), 'play').mockResolvedValue();
      const wrapper = await openMenuFor(asset);
      wrapper.getComponent(RowMenuStub).vm.$emit('action', 'play', asset);
      expect(play.mock.calls[0]![0]!.id).toBe(asset.id);
    });

    it.each(['open', 'rename', 'reuse'] as const)('re-emits %s to the host', async (action) => {
      const asset = makeAudio();
      const wrapper = await openMenuFor(asset);
      wrapper.getComponent(RowMenuStub).vm.$emit('action', action, asset);
      expect(wrapper.emitted(action)![0]).toEqual([asset]);
    });

    it('favorites from the menu by flipping the current state', async () => {
      const asset = makeAudio({ favorite: true });
      const favorite = vi.spyOn(useHistoryStore(), 'favoriteMedia').mockResolvedValue(true);
      const wrapper = await openMenuFor(asset);
      wrapper.getComponent(RowMenuStub).vm.$emit('action', 'favorite', asset);
      expect(favorite).toHaveBeenCalledWith(asset.id, false);
    });

    it('opens the editor inside the detail panel for edit', async () => {
      const asset = makeAudio();
      const wrapper = await openMenuFor(asset);
      wrapper.getComponent(RowMenuStub).vm.$emit('action', 'edit', asset);
      await flushPromises();
      expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(true);
      expect(openEditor).toHaveBeenCalledTimes(1);
    });

    it('downloads through a transient link', async () => {
      const asset = makeAudio();
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      const wrapper = await openMenuFor(asset);
      wrapper.getComponent(RowMenuStub).vm.$emit('action', 'download', asset);
      expect(click).toHaveBeenCalledTimes(1);
      const link = click.mock.contexts[0] as HTMLAnchorElement;
      expect(link.download).toBe(asset.title);
      expect(link.href).toBe(asset.url);
      expect(link.rel).toBe('noopener');
      click.mockRestore();
    });

    it('copies the prompt and lyrics and says so', async () => {
      const asset = makeAudio({ prompt: 'p', lyrics: 'l' });
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      try {
        const wrapper = await openMenuFor(asset);
        wrapper.getComponent(RowMenuStub).vm.$emit('action', 'copy-prompt', asset);
        await flushPromises();
        expect(writeText).toHaveBeenCalledWith('p\n\nl');
        expect(useAppStore().snackbarText).toBe('Prompt copied');
        expect(useAppStore().snackbar).toBe(true);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('reports a failed copy without throwing', async () => {
      const asset = makeAudio();
      vi.stubGlobal('navigator', {
        clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      });
      try {
        const wrapper = await openMenuFor(asset);
        wrapper.getComponent(RowMenuStub).vm.$emit('action', 'copy-prompt', asset);
        await flushPromises();
        expect(useAppStore().snackbarText).toBe('Could not copy. Please try again.');
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('hands the asset to another studio', async () => {
      const asset = makeAudio();
      const wrapper = await openMenuFor(asset);
      const target = { routeName: 'video-studio', label: 'Video' };
      wrapper.getComponent(RowMenuStub).vm.$emit('handoff', target, asset);
      expect(handoffOpen).toHaveBeenCalledWith(target, asset);
    });
  });

  describe('delete', () => {
    async function askDelete(asset: MediaAssetDto) {
      seed([asset]);
      const wrapper = mountView();
      await wrapper.get('[data-testid="track-row-more"]').trigger('click');
      wrapper.getComponent(RowMenuStub).vm.$emit('action', 'delete', asset);
      await nextTick();
      return wrapper;
    }

    it('asks first, and Keep leaves the asset alone', async () => {
      const asset = makeAudio({ title: 'Precious' });
      const remove = vi.spyOn(useHistoryStore(), 'deleteMedia').mockResolvedValue(true);
      const wrapper = await askDelete(asset);
      expect(wrapper.get('[data-testid="modal"]').text()).toContain('Delete audio');
      expect(wrapper.get('[data-testid="modal"]').text()).toContain('"Precious"');
      const keep = wrapper.findAll('[data-testid="modal"] button')[0]!;
      await keep.trigger('click');
      expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);
      expect(remove).not.toHaveBeenCalled();
    });

    it('deletes, closes its open panel and confirms with a toast', async () => {
      const asset = makeAudio();
      const remove = vi.spyOn(useHistoryStore(), 'deleteMedia').mockResolvedValue(true);
      const wrapper = await askDelete(asset);
      await wrapper.get('[data-testid="track-row-title"]').trigger('click');
      await wrapper.get('[data-testid="library-delete-confirm"]').trigger('click');
      await flushPromises();
      expect(remove).toHaveBeenCalledWith(asset.id);
      expect(useAppStore().snackbarText).toBe('Deleted');
      expect(wrapper.find('[data-testid="modal"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="detail-panel"]').exists()).toBe(false);
    });

    it('says so when the delete fails', async () => {
      const remove = vi.spyOn(useHistoryStore(), 'deleteMedia').mockResolvedValue(false);
      const wrapper = await askDelete(makeAudio());
      await wrapper.get('[data-testid="library-delete-confirm"]').trigger('click');
      await flushPromises();
      expect(remove).toHaveBeenCalledTimes(1);
      expect(useAppStore().snackbarText).toBe('Could not delete. Please try again.');
    });

    it('ignores a second confirm while deleting and disables the button', async () => {
      let resolve!: (value: boolean) => void;
      const remove = vi
        .spyOn(useHistoryStore(), 'deleteMedia')
        .mockReturnValue(new Promise<boolean>((done) => (resolve = done)));
      const wrapper = await askDelete(makeAudio());
      const confirm = wrapper.get('[data-testid="library-delete-confirm"]');
      await confirm.trigger('click');
      expect(confirm.text()).toBe('Deleting…');
      expect(confirm.attributes('disabled')).toBeDefined();
      await confirm.trigger('click');
      expect(remove).toHaveBeenCalledTimes(1);
      resolve(true);
      await flushPromises();
    });

    it('does nothing when confirm fires with nothing pending', async () => {
      const remove = vi.spyOn(useHistoryStore(), 'deleteMedia').mockResolvedValue(true);
      seed([makeAudio()]);
      const wrapper = mountView();
      wrapper.getComponent(AppModalStub).vm.$emit('close');
      await nextTick();
      expect(remove).not.toHaveBeenCalled();
    });
  });

  it('keeps the player title in step with a rename', async () => {
    const asset = makeAudio({ title: 'Old' });
    seed([asset]);
    const player = usePlayerStore();
    player.track = { id: asset.id, title: 'Old', src: asset.url };
    const update = vi.spyOn(player, 'updateTrackMeta');
    mountView();
    useHistoryStore().mediaAssets = [{ ...asset, title: 'New' }];
    await nextTick();
    expect(update).toHaveBeenCalledWith(asset.id, { title: 'New' });
  });

  describe('legacy image prints', () => {
    const legacy = () => makeImageObject({ _id: 'legacy-1', isFavorite: false });

    beforeEach(() => {
      imageHelpers.toggleImageFavorite.mockReset();
      imageHelpers.deleteImageObject.mockReset();
    });

    function mountWithLegacy() {
      const image = legacy();
      useUserStore().history = [image];
      return { image, wrapper: mountView() };
    }

    it('favorites through the image endpoint, never the media one', async () => {
      imageHelpers.toggleImageFavorite.mockResolvedValue(true);
      const media = vi.spyOn(useHistoryStore(), 'favoriteMedia');
      const { wrapper } = mountWithLegacy();
      await wrapper.get('[data-testid="visual-grid-favorite"]').trigger('click');
      await flushPromises();
      expect(imageHelpers.toggleImageFavorite).toHaveBeenCalledWith('legacy-1');
      expect(media).not.toHaveBeenCalled();
    });

    it('skips the toggle when the image is already in the asked state', async () => {
      const { image, wrapper } = mountWithLegacy();
      const print = toVisualAsset({ kind: 'image', item: image });
      wrapper.getComponent({ name: 'VisualGrid' }).vm.$emit('favorite', print, false);
      await flushPromises();
      expect(imageHelpers.toggleImageFavorite).not.toHaveBeenCalled();
    });

    it('toasts when the image favorite fails', async () => {
      imageHelpers.toggleImageFavorite.mockResolvedValue(false);
      const { wrapper } = mountWithLegacy();
      await wrapper.get('[data-testid="visual-grid-favorite"]').trigger('click');
      await flushPromises();
      expect(useAppStore().snackbarText).toBe('Could not update favorite. Please try again.');
    });

    it('deletes through the image endpoint, never the media one', async () => {
      imageHelpers.deleteImageObject.mockResolvedValue(true);
      const media = vi.spyOn(useHistoryStore(), 'deleteMedia');
      const { image, wrapper } = mountWithLegacy();
      const print = toVisualAsset({ kind: 'image', item: image });
      await wrapper.get('[data-testid="visual-grid-more"]').trigger('click');
      wrapper.getComponent(RowMenuStub).vm.$emit('action', 'delete', print);
      await nextTick();
      await wrapper.get('[data-testid="library-delete-confirm"]').trigger('click');
      await flushPromises();
      expect(imageHelpers.deleteImageObject).toHaveBeenCalledWith(image);
      expect(media).not.toHaveBeenCalled();
      expect(useAppStore().snackbarText).toBe('Deleted');
    });
  });
});
