import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MediaAssetDto } from '@visual-ai/shared';

import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';

import { makeImageObject } from '@/test/imageFixtures';

import LibraryView from './LibraryView.vue';

vi.mock('@/stores/flags', async () => (await import('@/test/flagsMock')).flagsModule);
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ isSignedIn: true }) }));
vi.mock('@/composables/useStudioHandoff', () => ({
  useStudioHandoff: () => ({ open: vi.fn() }),
}));
vi.mock('@/utils/peaks', () => ({
  cachedPeaks: vi.fn(() => null),
  placeholderPeaks: vi.fn(() => [0.5]),
}));

const audio = (id: string) =>
  ({
    id,
    type: 'audio',
    feature: 'music',
    modelKey: 'm',
    title: id,
    url: `https://cdn.test/${id}.mp3`,
    prompt: 'ambient',
    saved: true,
    createdAt: '2020-01-01T00:00:00.000Z',
  }) as MediaAssetDto;

let wrapper: VueWrapper | undefined;

async function mountPage() {
  const mounted = mount(LibraryView, {
    attachTo: document.body,
    props: { page: true },
    slots: { albums: '<div data-testid="albums-slot" />' },
    global: {
      stubs: {
        TrackDetailPanel: true,
        RowMenu: true,
        WaveformStrip: true,
        CoverArt: true,
        SafeImage: true,
        CollectionPicker: true,
        teleport: true,
      },
    },
  });
  wrapper = mounted;
  await flushPromises();
  return mounted;
}

const item = (mounted: VueWrapper, id: string) => mounted.get(`[data-asset-id="${id}"]`);
const shiftSelect = async (mounted: VueWrapper, id: string) => {
  await item(mounted, id).trigger('click', { shiftKey: true });
  await nextTick();
};
const bar = (mounted: VueWrapper) => mounted.find('[data-testid="library-bulk-bar"]');

describe('LibraryView select mode', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    const history = useHistoryStore();
    vi.spyOn(history, 'loadMedia').mockResolvedValue();
    history.mediaAssets = [audio('song-a')];
    useUserStore().history = [makeImageObject({ _id: 'img-1' })];
  });
  afterEach(() => wrapper?.unmount());

  it.each([
    ['all', true],
    ['images', true],
    ['videos', false],
    ['music', false],
    ['songs', false],
    ['speech', false],
  ])('shows the collections strip on the %s tab: %s (R52)', async (tab, isShown) => {
    const mounted = await mountPage();

    await mounted.setProps({ query: { tab, q: '', sort: 'newest' } });
    await flushPromises();

    expect(mounted.find('[data-testid="albums-slot"]').exists()).toBe(isShown);
  });

  it('offers album actions for an image-only selection', async () => {
    const mounted = await mountPage();

    await shiftSelect(mounted, 'img-1');

    expect(bar(mounted).text()).toContain('1 selected');
    expect(mounted.findComponent({ name: 'CollectionPicker' }).exists()).toBe(true);
  });

  it('offers no album action once the selection is mixed', async () => {
    const mounted = await mountPage();

    await shiftSelect(mounted, 'img-1');
    await item(mounted, 'song-a').trigger('click');
    await nextTick();

    expect(bar(mounted).text()).toContain('2 selected');
    expect(mounted.findComponent({ name: 'CollectionPicker' }).exists()).toBe(false);
  });

  it.each([
    ['nothing was ticked', 0],
    ['the only tick was removed', 2],
  ])('leaves select mode on Esc when %s', async (_state, clicks) => {
    const mounted = await mountPage();
    const toggle = mounted.get('[data-testid="library-select-toggle"]');
    await toggle.trigger('click');
    for (let click = 0; click < clicks; click += 1) {
      await item(mounted, 'song-a').trigger('click');
    }
    expect(toggle.text()).toBe('Cancel');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await flushPromises();

    expect(toggle.text()).toBe('Select');
    expect(mounted.find('[data-testid="library-select-check"]').exists()).toBe(false);
  });

  it('asks to confirm with the exact count, and Esc there keeps the selection', async () => {
    const mounted = await mountPage();
    await shiftSelect(mounted, 'img-1');
    await item(mounted, 'song-a').trigger('click');

    await mounted.get('[data-testid="library-bulk-delete"]').trigger('click');
    expect(mounted.get('[role="alertdialog"] h2').text()).toBe('Delete 2 items?');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await nextTick();

    expect(mounted.find('[role="alertdialog"]').exists()).toBe(false);
    expect(bar(mounted).text()).toContain('2 selected');
  });
});

describe('LibraryView favorite, rename and paging', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    const history = useHistoryStore();
    vi.spyOn(history, 'loadMedia').mockResolvedValue();
    history.mediaAssets = [audio('song-a')];
    useUserStore().history = [makeImageObject({ _id: 'img-1' })];
  });
  afterEach(() => wrapper?.unmount());

  const announced = (mounted: VueWrapper) =>
    mounted.get('[data-testid="library-announcer"]').text();

  it.each([
    [true, 'song-a added to favorites'],
    [false, ''],
  ])('announces a favorite only when the save succeeds (%s)', async (isSaved, message) => {
    vi.spyOn(useHistoryStore(), 'favoriteMedia').mockResolvedValue(isSaved);
    const mounted = await mountPage();

    await item(mounted, 'song-a').get('[aria-pressed]').trigger('click');
    await flushPromises();

    expect(announced(mounted)).toBe(message);
  });

  it('offers no rename field for an image asked to rename', async () => {
    const mounted = await mountPage();
    await item(mounted, 'img-1').get('[aria-haspopup="menu"]').trigger('click');
    const menu = mounted.findComponent({ name: 'RowMenu' });

    menu.vm.$emit('action', 'rename', menu.props('asset'));
    await nextTick();

    expect(menu.props('asset')).toMatchObject({ id: 'img-1', type: 'image' });
    expect(mounted.find('[data-testid="inline-rename"]').exists()).toBe(false);
  });

  it('opens the rename field on a title double-click, but not in select mode', async () => {
    const mounted = await mountPage();
    const title = () => item(mounted, 'song-a').get('[data-testid="track-row-title"]');
    const field = () => mounted.find('[data-testid="inline-rename"]');

    await shiftSelect(mounted, 'img-1');
    await title().trigger('dblclick');
    expect(field().exists()).toBe(false);

    await mounted.get('[data-testid="library-select-toggle"]').trigger('click');
    await title().trigger('dblclick');
    expect(field().exists()).toBe(true);
  });

  it('pages in the next items from Load more', async () => {
    const history = useHistoryStore();
    const loadMore = vi.spyOn(history, 'loadMoreMedia').mockResolvedValue();
    history.mediaNextCursor = 'cursor-2';
    const mounted = await mountPage();

    await mounted.get('[data-testid="library-load-more"]').trigger('click');

    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('offers a retry after a failed page, and clears it once a page of known items loads', async () => {
    const history = useHistoryStore();
    const loadMore = vi.spyOn(history, 'loadMoreMedia').mockResolvedValue();
    history.mediaNextCursor = 'cursor-2';
    const mounted = await mountPage();
    const button = () => mounted.get('[data-testid="library-load-more"]');
    const error = () => mounted.find('[data-testid="library-load-more-error"]');

    await button().trigger('click');
    await flushPromises();
    expect(button().text()).toBe('Try again');
    expect(error().text()).toBe('Couldn’t load more of your library.');

    loadMore.mockImplementation(async () => {
      history.mediaNextCursor = 'cursor-3';
    });
    await button().trigger('click');
    await flushPromises();
    expect(button().text()).toBe('Load more');
    expect(error().exists()).toBe(false);
  });
});
