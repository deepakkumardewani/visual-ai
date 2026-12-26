import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import StructureStrip from '@/components/Song/StructureStrip.vue';

import type { LyricsSection } from '@/composables/useLyricsSections';
import { installMatchMedia } from '@/test/matchMediaMock';

const SECTIONS: LyricsSection[] = [
  { id: 'a', type: null, label: 'Lyrics', body: 'opening words' },
  { id: 'b', type: 'chorus', label: 'Chorus', body: 'sing' },
  { id: 'c', type: 'bridge', label: 'Bridge', body: 'turn' },
];
const BLANK: LyricsSection[] = [{ id: 'a', type: null, label: 'Lyrics', body: '  \n' }];

const cleanups: (() => void)[] = [];

const mountStrip = (sections: LyricsSection[] = SECTIONS, activeId?: string) => {
  const wrapper = mount(StructureStrip, {
    props: { sections, activeId },
    attachTo: document.body,
  });
  cleanups.push(() => wrapper.unmount());
  return wrapper;
};

type Strip = ReturnType<typeof mountStrip>;
const tags = (wrapper: Strip) => wrapper.findAll('[data-testid="structure-tag"]');
const addButton = (wrapper: Strip) => wrapper.get('[data-testid="structure-add"]');

const setLayout = (element: Element, values: Record<string, number>) => {
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(element, key, { configurable: true, value });
  }
};

/** happy-dom has no layout: a 200px window over 800px of tags, the Bridge tag at 400px. */
const overflowing = (wrapper: Strip, scrollLeft = 0) => {
  const scroller = tags(wrapper)[0].element.parentElement!;
  setLayout(scroller, { clientWidth: 200, scrollWidth: 800, scrollLeft });
  setLayout(tags(wrapper)[2].element, { offsetLeft: 400, offsetWidth: 60 });
  const scrollTo = vi.fn();
  scroller.scrollTo = scrollTo;
  return { scroller, scrollTo };
};

/** Only observers still connected are told about a resize, as in a browser. */
const stubResizeObserver = () => {
  const live = new Map<object, () => void>();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe() {
        live.set(this, this.callback);
      }
      unobserve() {}
      disconnect() {
        live.delete(this);
      }
    },
  );
  return () => live.forEach((callback) => callback());
};

describe('StructureStrip', () => {
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('shows no tags for blank lyrics and spells out the add action', () => {
    const wrapper = mountStrip(BLANK);
    expect(tags(wrapper)).toHaveLength(0);
    expect(addButton(wrapper).text()).toBe('Add section');
  });

  it.each<[string, LyricsSection]>([
    ['untagged words', { id: 'a', type: null, label: 'Lyrics', body: 'hello' }],
    ['an empty tagged part', { id: 'a', type: 'verse', label: 'Verse 1', body: '' }],
  ])('counts %s as a part', (_, section) => {
    const wrapper = mountStrip([section]);
    expect(tags(wrapper)).toHaveLength(1);
    expect(addButton(wrapper).text()).toBe('');
    expect(addButton(wrapper).attributes('aria-label')).toBe('Add section');
  });

  it('names each part with its place and marks only the active one', () => {
    const wrapper = mountStrip(SECTIONS, 'b');
    expect(tags(wrapper).map((tag) => tag.attributes('aria-label'))).toEqual([
      'Lyrics, part 1 of 3',
      'Chorus, part 2 of 3',
      'Bridge, part 3 of 3',
    ]);
    expect(tags(wrapper).map((tag) => tag.attributes('aria-current'))).toEqual([
      undefined,
      'true',
      undefined,
    ]);
  });

  it.each<[LyricsSection['type'], string]>([
    ['intro', 'tw-bg-cover-umber'],
    ['verse', 'tw-bg-ink-faint'],
    ['chorus', 'tw-bg-accent'],
    ['bridge', 'tw-bg-gold'],
    ['outro', 'tw-bg-cover-umber'],
    [null, 'tw-bg-hairline'],
  ])('rules a %s part in %s', (type, ruleColour) => {
    const wrapper = mountStrip([{ id: 'a', type, label: 'Part', body: 'words' }]);
    const rules = tags(wrapper)[0]
      .findAll('[aria-hidden="true"]')
      .filter((mark) => mark.classes().includes(ruleColour));
    expect(rules).toHaveLength(1);
  });

  it('asks to select the clicked part', async () => {
    const wrapper = mountStrip();
    await tags(wrapper)[2].trigger('click');
    expect(wrapper.emitted('select')).toEqual([['c']]);
  });

  it('asks to add the section type picked from the menu', async () => {
    const wrapper = mountStrip();
    await addButton(wrapper).trigger('click');
    await flushPromises();
    document.querySelector<HTMLElement>('[data-testid="structure-add-outro"]')!.click();
    await flushPromises();
    expect(wrapper.emitted('add')).toEqual([['outro']]);
  });

  it('scrolls a newly active part to the middle of the strip', async () => {
    const wrapper = mountStrip();
    const { scrollTo } = overflowing(wrapper);
    await wrapper.setProps({ activeId: 'c' });
    // 400 - (200 - 60) / 2
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 330, behavior: 'smooth' });
  });

  it('jumps without animation under reduced motion', async () => {
    const media = installMatchMedia({ reducedMotion: true });
    cleanups.push(media.restore);
    const wrapper = mountStrip();
    const { scrollTo } = overflowing(wrapper);
    await wrapper.setProps({ activeId: 'c' });
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 330, behavior: 'instant' });
  });

  it('does not scroll when every part fits or none is active', async () => {
    const wrapper = mountStrip();
    const { scroller, scrollTo } = overflowing(wrapper);
    await wrapper.setProps({ activeId: 'gone' });
    setLayout(scroller, { scrollWidth: 200 });
    await wrapper.setProps({ activeId: 'c' });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it.each([
    [0, false, true],
    [1, false, true],
    [300, true, true],
    [599, true, false],
    [600, true, false],
  ])('at scroll offset %i fades before: %s, after: %s', async (scrollLeft, before, after) => {
    const wrapper = mountStrip();
    await flushPromises();
    const { scroller } = overflowing(wrapper, scrollLeft);
    scroller.dispatchEvent(new Event('scroll'));
    await flushPromises();
    expect(scroller.classList.contains('strip--before')).toBe(before);
    expect(scroller.classList.contains('strip--after')).toBe(after);
  });

  it('re-centres the active part and updates the fades when the strip resizes', async () => {
    const resize = stubResizeObserver();
    const wrapper = mountStrip(SECTIONS, 'c');
    await flushPromises();
    const { scroller, scrollTo } = overflowing(wrapper, 300);
    resize();
    await flushPromises();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 330, behavior: 'instant' });
    expect(scroller.classList.contains('strip--after')).toBe(true);
  });
});
