import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import type { HistoryChipId } from '@/pages/utils';
import { APP_SURFACE } from '@/utils/dashboardRoutes';

import LibraryEmpty from './LibraryEmpty.vue';
import { LIBRARY_LOAD_ERROR, type LibraryEmptyState } from './libraryEmpty';

const RouterLinkStub = {
  name: 'RouterLink',
  props: ['to'],
  template: '<a :data-route="to.name"><slot /></a>',
};

function mountEmpty(
  props: { state: LibraryEmptyState; tab: HistoryChipId } & Record<string, unknown>,
) {
  return mount(LibraryEmpty, { props, global: { stubs: { RouterLink: RouterLinkStub } } });
}

describe('LibraryEmpty', () => {
  it('exposes one wording for a failed load', () => {
    expect(LIBRARY_LOAD_ERROR.heading).toBe('Your library didn’t load.');
    expect(LIBRARY_LOAD_ERROR.message).toContain('credits are as they were');
  });

  describe('loading', () => {
    it('shows tiles plus rows on a visual tab', () => {
      const wrapper = mountEmpty({ state: 'loading', tab: 'images' });
      expect(wrapper.get('[data-testid="library-loading"]').attributes('role')).toBe('status');
      expect(wrapper.text()).toContain('Loading your library');
      expect(wrapper.findAll('.tw-aspect-square')).toHaveLength(5);
      expect(wrapper.findAll('span.tw-h-\\[4\\.25rem\\]')).toHaveLength(4);
    });

    it('drops the tiles on an audio tab', () => {
      const wrapper = mountEmpty({ state: 'loading', tab: 'songs' });
      expect(wrapper.findAll('.tw-aspect-square')).toHaveLength(0);
      expect(wrapper.findAll('span.tw-h-\\[4\\.25rem\\]')).toHaveLength(4);
    });

    it('is rows only and one row longer in compact mode', () => {
      const wrapper = mountEmpty({ state: 'loading', tab: 'all', compact: true });
      expect(wrapper.findAll('.tw-aspect-square')).toHaveLength(0);
      expect(wrapper.findAll('span.tw-h-\\[4\\.25rem\\]')).toHaveLength(5);
    });
  });

  describe('empty', () => {
    it.each([
      ['all', 'Make an image', APP_SURFACE.CREATE],
      ['images', 'Make an image', APP_SURFACE.CREATE],
      ['videos', 'Make a video', APP_SURFACE.VIDEO],
      ['music', 'Make music', APP_SURFACE.AUDIO_MUSIC],
      ['songs', 'Make a song', APP_SURFACE.AUDIO_SONG],
      ['speech', 'Make speech', APP_SURFACE.AUDIO_SPEECH],
    ] as const)('on the %s tab offers one action to its studio', (tab, label, route) => {
      const wrapper = mountEmpty({ state: 'empty', tab });
      const action = wrapper.get('[data-testid="library-empty-action"]');
      expect(action.text()).toBe(label);
      expect(action.attributes('data-route')).toBe(route);
      expect(wrapper.findAll('h2')).toHaveLength(1);
      expect(wrapper.findAll('ul li')).toHaveLength(3);
    });

    it('uses ghost cover sleeves on audio tabs and blank prints on visual tabs', () => {
      const audio = mountEmpty({ state: 'empty', tab: 'songs' });
      expect(audio.findAll('img').length).toBeGreaterThan(0);
      expect(audio.find('[data-testid="library-empty-action"] rect').exists()).toBe(true);
      const visual = mountEmpty({ state: 'empty', tab: 'images' });
      expect(visual.findAll('ul li img')).toHaveLength(0);
      expect(visual.find('ul svg').exists()).toBe(true);
      expect(visual.get('[data-testid="library-empty-action"] path').attributes('d')).toBe(
        'M12 5v14M5 12h14',
      );
    });

    it('gives each example on the All tab the artwork of its own kind', () => {
      const wrapper = mountEmpty({ state: 'empty', tab: 'all' });
      const hasCover = wrapper.findAll('ul li').map((row) => row.find('img').exists());
      expect(hasCover).toEqual([false, true, true]);
    });

    it('labels the section with the heading and keeps the sleeves decorative', () => {
      const wrapper = mountEmpty({ state: 'empty', tab: 'videos' });
      expect(wrapper.get('[data-testid="library-empty"]').attributes('aria-label')).toBe(
        'No videos on the reel yet.',
      );
      expect(wrapper.get('ul').attributes('aria-hidden')).toBe('true');
    });
  });

  describe('no-results', () => {
    it('names the query and the fields searched for the tab', () => {
      const wrapper = mountEmpty({ state: 'no-results', tab: 'songs', query: 'monsoon' });
      expect(wrapper.get('h2').text()).toBe('Nothing matches “monsoon”');
      expect(wrapper.text()).toContain('No songs have that in the titles or lyrics.');
      expect(wrapper.find('[data-testid="library-search-all"]').exists()).toBe(false);
    });

    it('hints at another tab with singular and plural match wording', () => {
      const one = mountEmpty({
        state: 'no-results',
        tab: 'music',
        query: 'x',
        elsewhere: { label: 'Songs', count: 1 },
      });
      expect(one.text()).toContain('It might be in Songs, which has 1 match.');
      const many = mountEmpty({
        state: 'no-results',
        tab: 'music',
        query: 'x',
        elsewhere: { label: 'Songs', count: 3 },
      });
      expect(many.text()).toContain('which has 3 matches.');
    });

    it.each([
      ['', true, 'Show everything'],
      ['monsoon', true, 'Clear search and filter'],
      ['monsoon', false, 'Clear search'],
    ])('for query "%s" with Favorites %s offers "%s"', async (query, favoritesOnly, label) => {
      const wrapper = mountEmpty({ state: 'no-results', tab: 'songs', query, favoritesOnly });
      const button = wrapper.get('[data-testid="library-clear-search"]');
      expect(button.text()).toBe(label);
      await button.trigger('click');
      expect(wrapper.emitted('clear-search')).toHaveLength(1);
    });

    it('offers nothing to clear without a search or Favorites', () => {
      const wrapper = mountEmpty({ state: 'no-results', tab: 'songs' });
      expect(wrapper.find('[data-testid="library-clear-search"]').exists()).toBe(false);
    });

    it('emits clear-search and, when offered, search-all', async () => {
      const wrapper = mountEmpty({
        state: 'no-results',
        tab: 'all',
        query: 'q',
        canSearchAll: true,
        compact: true,
      });
      await wrapper.get('[data-testid="library-clear-search"]').trigger('click');
      await wrapper.get('[data-testid="library-search-all"]').trigger('click');
      expect(wrapper.emitted('clear-search')).toHaveLength(1);
      expect(wrapper.emitted('search-all')).toHaveLength(1);
    });
  });
});
