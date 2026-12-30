import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import LibraryTabs from './LibraryTabs.vue';

const TABS = [
  { id: 'all', label: 'All', count: 5 },
  { id: 'images', label: 'Images', count: 3 },
  { id: 'songs', label: 'Songs', count: 0 },
] as const;

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  vi.restoreAllMocks();
});

function mountTabs(props: Record<string, unknown> = {}) {
  const mounted = mount(LibraryTabs, {
    attachTo: document.body,
    props: { tabs: TABS, selected: 'all', panelId: 'panel-1', idBase: 'tab', ...props },
  });
  wrapper = mounted;
  return mounted;
}

const tab = (mounted: VueWrapper, id: string) => mounted.get(`[data-testid="library-tab-${id}"]`);

describe('LibraryTabs', () => {
  it('renders a labelled tablist whose tabs point at the panel', () => {
    const mounted = mountTabs();

    expect(mounted.get('[role="tablist"]').attributes('aria-label')).toBe('Library type');
    expect(mounted.findAll('[role="tab"]')).toHaveLength(3);
    expect(tab(mounted, 'images').attributes('id')).toBe('tab-images');
    expect(tab(mounted, 'images').attributes('aria-controls')).toBe('panel-1');
  });

  it('gives only the selected tab aria-selected and a tab stop', () => {
    const mounted = mountTabs({ selected: 'images' });

    expect(tab(mounted, 'images').attributes('aria-selected')).toBe('true');
    expect(tab(mounted, 'images').attributes('tabindex')).toBe('0');
    expect(tab(mounted, 'all').attributes('aria-selected')).toBe('false');
    expect(tab(mounted, 'all').attributes('tabindex')).toBe('-1');
  });

  it('shows known counts and leaves an empty tab without one', () => {
    const mounted = mountTabs({ showCounts: true });

    expect(mounted.get('[data-testid="library-tab-count-all"]').text()).toBe('5');
    expect(mounted.get('[data-testid="library-tab-count-images"]').text()).toBe('3');
    expect(mounted.find('[data-testid="library-tab-count-songs"]').exists()).toBe(false);
  });

  it('shows no count at all while the numbers are unknown', () => {
    const mounted = mountTabs({ showCounts: false });

    expect(mounted.find('[data-testid^="library-tab-count-"]').exists()).toBe(false);
  });

  it('emits the clicked tab', async () => {
    const mounted = mountTabs();

    await tab(mounted, 'songs').trigger('click');

    expect(mounted.emitted('select')).toEqual([['songs']]);
  });

  it.each([
    ['ArrowRight', 'all', 'images'],
    ['ArrowRight', 'songs', 'all'],
    ['ArrowLeft', 'images', 'all'],
    ['ArrowLeft', 'all', 'songs'],
    ['Home', 'songs', 'all'],
    ['End', 'all', 'songs'],
  ])('%s from %s selects and focuses %s', async (key, from, to) => {
    const mounted = mountTabs({ selected: from });

    await tab(mounted, from).trigger('keydown', { key });
    await flushPromises();

    expect(mounted.emitted('select')).toEqual([[to]]);
    expect(document.activeElement).toBe(tab(mounted, to).element);
  });

  it('leaves other keys to the browser', async () => {
    const mounted = mountTabs();
    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });

    tab(mounted, 'all').element.dispatchEvent(event);
    await flushPromises();

    expect(event.defaultPrevented).toBe(false);
    expect(mounted.emitted('select')).toBeUndefined();
  });

  describe('keeping the selected tab in view', () => {
    const STRIP_WIDTH = 100;
    const GUTTER = 8;
    let tabWidth = 60;

    /** Lays the tabs out side by side in a narrow strip that scrolls; jsdom has no layout. */
    function stubLayout() {
      tabWidth = 60;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        function (this: HTMLElement) {
          const strip = this.closest<HTMLElement>('[role="tablist"]');
          if (!strip || strip === this) return new DOMRect(0, 0, STRIP_WIDTH, 44);
          const index = Array.from(strip.children).indexOf(this);
          return new DOMRect(GUTTER + index * tabWidth - strip.scrollLeft, 0, tabWidth, 44);
        },
      );
    }

    const scrollLeft = (mounted: VueWrapper) => mounted.get('[role="tablist"]').element.scrollLeft;

    it('reveals a deep-linked tab on mount', () => {
      stubLayout();
      expect(scrollLeft(mountTabs({ selected: 'songs' }))).toBe(96);
    });

    it('leaves the strip alone when the tab already fits', () => {
      stubLayout();
      expect(scrollLeft(mountTabs({ selected: 'all' }))).toBe(0);
    });

    it('follows the selection in both directions', async () => {
      stubLayout();
      const mounted = mountTabs({ selected: 'all' });

      await mounted.setProps({ selected: 'songs' });
      expect(scrollLeft(mounted)).toBe(96);
      await mounted.setProps({ selected: 'images' });
      expect(scrollLeft(mounted)).toBe(60);
    });

    it('reveals the tab again once the counts widen the strip', async () => {
      stubLayout();
      const mounted = mountTabs({ selected: 'songs', showCounts: false });

      tabWidth = 80;
      await mounted.setProps({ showCounts: true });
      expect(scrollLeft(mounted)).toBe(156);
    });

    it('keeps a strip the user scrolled when the counts have not changed', async () => {
      stubLayout();
      const mounted = mountTabs({ selected: 'songs', showCounts: true });
      mounted.get('[role="tablist"]').element.scrollLeft = 0;

      await mounted.setProps({ tabs: TABS.map((entry) => ({ ...entry })) });
      expect(scrollLeft(mounted)).toBe(0);
    });
  });
});
