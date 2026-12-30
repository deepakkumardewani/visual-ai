import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import type { HandoffTarget } from '@/composables/useStudioHandoff';
import { setFlags } from '@/test/flagsMock';
import { APP_SURFACE } from '@/utils/dashboardRoutes';

import RowMenu from './RowMenu.vue';
import { ANCHOR_GAP_PX, VIEWPORT_MARGIN_PX, placeMenu, rowMenuGroups } from './rowMenu';

const { route } = vi.hoisted(() => ({ route: { name: 'library' } }));
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => route,
}));
vi.mock('@/stores/flags', async () => (await import('@/test/flagsMock')).flagsModule);
vi.mock('@/utils/peaks', () => ({
  cachedPeaks: vi.fn(() => null),
  placeholderPeaks: vi.fn(() => [0.2, 0.4, 0.6]),
}));

let counter = 0;
function makeAsset(overrides: Partial<MediaAssetDto> = {}): MediaAssetDto {
  counter += 1;
  return {
    id: `asset-${counter}`,
    type: 'audio',
    feature: 'music',
    modelKey: 'unknown-model',
    title: `Item ${counter}`,
    url: `https://cdn.test/a${counter}`,
    prompt: 'dreamy synth',
    durationSec: 83,
    creditsCharged: 1,
    saved: true,
    createdAt: '2020-01-01T00:00:00.000Z',
    ...overrides,
  } as MediaAssetDto;
}

const TARGET: HandoffTarget = {
  label: 'Autocaption',
  routeName: 'tools-autocaption',
};
const ids = (groups: ReturnType<typeof rowMenuGroups>) => groups.map((g) => g.map((i) => i.id));

describe('rowMenuGroups', () => {
  it('groups audio as Play/Edit/Rename/Favorite, files, then Delete', () => {
    const groups = rowMenuGroups(makeAsset(), []);
    expect(ids(groups)).toEqual([
      ['play', 'edit', 'rename', 'favorite'],
      ['download', 'copy-prompt', 'reuse'],
      ['delete'],
    ]);
  });

  it('gives images Open and Favorite only, and videos Open, Rename and Favorite', () => {
    expect(ids(rowMenuGroups(makeAsset({ type: 'image' }), []))[0]).toEqual(['open', 'favorite']);
    expect(ids(rowMenuGroups(makeAsset({ type: 'video' }), []))[0]).toEqual([
      'open',
      'rename',
      'favorite',
    ]);
  });

  it('flips the favorite wording', () => {
    const on = rowMenuGroups(makeAsset({ favorite: true }), [])[0].find((i) => i.id === 'favorite');
    const off = rowMenuGroups(makeAsset({ favorite: false }), [])[0].find(
      (i) => i.id === 'favorite',
    );
    expect(on?.label).toBe('Remove favorite');
    expect(off?.label).toBe('Favorite');
  });

  it('describes the download by format, defaulting per type', () => {
    const download = (a: MediaAssetDto) =>
      rowMenuGroups(a, [])[1].find((i) => i.id === 'download')?.description;
    expect(download(makeAsset({ format: 'wav' }))).toBe('WAV, original quality');
    expect(download(makeAsset())).toBe('MP3, original quality');
    expect(download(makeAsset({ type: 'video' }))).toBe('MP4, original quality');
    expect(download(makeAsset({ type: 'image' }))).toBe('PNG, original quality');
  });

  it('words copy-prompt by whether lyrics exist', () => {
    const copy = (a: MediaAssetDto) =>
      rowMenuGroups(a, [])[1].find((i) => i.id === 'copy-prompt')?.description;
    expect(copy(makeAsset({ lyrics: 'la' }))).toBe('Put the style and lyrics on your clipboard');
    expect(copy(makeAsset())).toBe('Put the prompt on your clipboard');
  });

  it.each([
    [{ feature: FeatureType.SONG }, 'Reuse in Song studio'],
    [{ feature: FeatureType.SPEECH }, 'Reuse in Speech studio'],
    [{ feature: 'music' }, 'Reuse in Music studio'],
    [{ type: 'video', feature: 'text-to-video' }, 'Reuse in Video studio'],
    [{ type: 'image', feature: 'text-to-image' }, 'Reuse in Image studio'],
    [{ type: 'image', feature: 'watermark_image' }, 'Reuse in Image watermark studio'],
    [{ type: 'video', feature: 'watermark_video' }, 'Reuse in Video watermark studio'],
  ])('labels reuse for %j', (overrides, label) => {
    const reuse = rowMenuGroups(makeAsset(overrides as Partial<MediaAssetDto>), [])[1].find(
      (i) => i.id === 'reuse',
    );
    expect(reuse?.label).toBe(label);
  });

  it('offers no prompt actions for captioned videos, which have no prompt', () => {
    const captioned = makeAsset({ type: 'video', feature: FeatureType.AUTOCAPTION });
    expect(ids(rowMenuGroups(captioned, []))[1]).toEqual(['download']);
  });

  it('names the studio the host reuses into, not the one that made the item', () => {
    const watermarked = makeAsset({ type: 'image', feature: 'watermark_image' as never });
    const reuse = rowMenuGroups(watermarked, [], 'Sketch')[1].find((i) => i.id === 'reuse');
    expect(reuse?.label).toBe('Reuse in Sketch studio');
  });

  it('adds a handoff group before a danger Delete', () => {
    const groups = rowMenuGroups(makeAsset({ type: 'video' }), [TARGET]);
    expect(groups).toHaveLength(4);
    expect(groups[2][0]).toMatchObject({
      id: 'handoff:tools-autocaption',
      label: 'Use in Autocaption',
      target: TARGET,
    });
    expect(groups[3][0]).toMatchObject({ id: 'delete', danger: true });
  });
});

describe('RowMenu', () => {
  const originalSize = { width: window.innerWidth, height: window.innerHeight };
  let wrapper: VueWrapper | undefined;
  let anchor: HTMLButtonElement;

  beforeEach(() => {
    setActivePinia(createPinia());
    setFlags('all');
    anchor = document.createElement('button');
    document.body.appendChild(anchor);
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    anchor.remove();
    document.body.innerHTML = '';
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: originalSize.width,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: originalSize.height,
    });
  });

  async function mountMenu(
    asset: MediaAssetDto,
    props: Record<string, unknown> = {},
  ): Promise<VueWrapper> {
    wrapper = mount(RowMenu, {
      props: {
        asset,
        anchor,
        open: true,
        'onUpdate:open': (v: boolean) => wrapper?.setProps({ open: v }),
        ...props,
      },
      global: { stubs: { Transition: false } },
      attachTo: document.body,
    });
    await flushPromises();
    return wrapper;
  }

  const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const items = () => Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'));

  it('renders nothing while closed', async () => {
    await mountMenu(makeAsset(), { open: false });
    expect(q('row-menu')).toBeNull();
  });

  it('shows the title, meta line and cover for audio', async () => {
    await mountMenu(makeAsset({ title: 'Night Drive', feature: FeatureType.SONG }));
    const menu = q('row-menu')!;
    expect(menu.textContent).toContain('Night Drive');
    expect(menu.textContent).toContain('Song · 1:23 · unknown-model');
    expect(menu.querySelector('img')).not.toBeNull();
    expect(menu.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe(
      'Actions for Night Drive',
    );
  });

  it('omits cover and duration for an image without one', async () => {
    await mountMenu(
      makeAsset({
        type: 'image',
        feature: 'text-to-image' as never,
        durationSec: undefined,
      }),
    );
    const menu = q('row-menu')!;
    expect(menu.querySelector('img')).toBeNull();
    expect(menu.textContent).toContain('Image · unknown-model');
  });

  it('pins only the Delete group, so a capped menu still shows it', async () => {
    await mountMenu(makeAsset());
    const pinned = Array.from(q('row-menu')!.querySelectorAll('li.tw-sticky'));
    expect(pinned).toHaveLength(1);
    expect(pinned[0]!.contains(q('row-menu-delete'))).toBe(true);
    expect(pinned[0]!.querySelectorAll('[role="menuitem"]')).toHaveLength(1);
  });

  it('shows the scroll cue only while items remain below', async () => {
    const heights = [
      vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(500),
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400),
    ];
    try {
      await mountMenu(makeAsset());
      const cueClasses = () => q('row-menu-scroll-cue')!.classList;
      expect(cueClasses()).toContain('tw-opacity-100');

      q('row-menu')!.scrollTop = 100;
      q('row-menu')!.dispatchEvent(new Event('scroll'));
      await flushPromises();
      expect(cueClasses()).toContain('tw-opacity-0');
    } finally {
      heights.forEach((spy) => spy.mockRestore());
    }
  });

  it('shows no scroll cue when the whole menu fits', async () => {
    await mountMenu(makeAsset());
    expect(q('row-menu-scroll-cue')!.classList).toContain('tw-opacity-0');
  });

  it.each([
    ['the desktop panel', true, ['row-menu']],
    ['the 375 sheet and its scrim', false, ['row-menu', 'row-menu-scrim']],
  ])('plays the enter animation of %s when mounted already open', async (_name, matches, parts) => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    // Checked before the first frame, while the enter-from state is still applied.
    const mounted = mountMenu(makeAsset());
    for (const part of parts) expect(q(part)!.classList).toContain('tw-opacity-0');
    await mounted;
  });

  it('focuses the first item on open', async () => {
    await mountMenu(makeAsset());
    expect(document.activeElement).toBe(items()[0]);
  });

  it('places the panel under the trigger, right-aligned', async () => {
    anchor.getBoundingClientRect = () =>
      ({ top: 100, bottom: 130, right: 900, left: 860 }) as DOMRect;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 800,
    });
    await mountMenu(makeAsset());
    const style = q('row-menu')!.style;
    expect(style.top).toBe('136px');
    expect(style.right).toBe('100px');
  });

  it('flips above the trigger when there is no room below', async () => {
    anchor.getBoundingClientRect = () =>
      ({ top: 700, bottom: 730, right: 990, left: 950 }) as DOMRect;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 740,
    });
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    try {
      await mountMenu(makeAsset());
      const style = q('row-menu')!.style;
      // Bottom edge sits 6px above the trigger's top (740 - 700 + 6).
      expect(style.top).toBe('');
      expect(style.bottom).toBe('46px');
      expect(style.right).toBe('12px');
    } finally {
      height.mockRestore();
    }
  });

  it('uses the sheet layout below the desktop breakpoint with a scrim', async () => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    await mountMenu(makeAsset());
    expect(q('row-menu')!.getAttribute('style') ?? '').toBe('');
    expect(q('row-menu')!.className).toContain('tw-inset-x-2');
    expect(document.body.querySelector('[aria-hidden="true"].tw-fixed')).not.toBeNull();
  });

  it('emits action, closes and returns focus to the trigger', async () => {
    const asset = makeAsset();
    const w = await mountMenu(asset);
    q('row-menu-rename')!.click();
    await flushPromises();
    expect(w.emitted('action')).toEqual([['rename', asset]]);
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(document.activeElement).toBe(anchor);
  });

  it('emits handoff with the target for a handoff item', async () => {
    const asset = makeAsset({ type: 'video' });
    const w = await mountMenu(asset);
    q('row-menu-handoff:tools-video-watermark')!.click();
    await flushPromises();
    expect(w.emitted('handoff')).toEqual([
      [
        {
          label: 'Video watermark',
          routeName: APP_SURFACE.TOOLS_VIDEO_WATERMARK,
        },
        asset,
      ],
    ]);
    expect(w.emitted('action')).toBeUndefined();
  });

  it('does not offer to send a file to the studio that is already open', async () => {
    route.name = APP_SURFACE.TOOLS_AUTOCAPTION;
    try {
      await mountMenu(makeAsset({ type: 'video', feature: FeatureType.AUTOCAPTION }));
    } finally {
      route.name = 'library';
    }
    const labels = items().map((item) => item.textContent);
    expect(labels.some((label) => label?.includes('Use in Video watermark'))).toBe(true);
    expect(labels.some((label) => label?.includes('Use in Autocaption'))).toBe(false);
  });

  it('names the tool that made a video once, not "Image"', async () => {
    await mountMenu(
      makeAsset({ type: 'video', feature: FeatureType.AUTOCAPTION, modelKey: 'AUTOCAPTION' }),
    );
    const { textContent } = q('row-menu')!;
    expect(textContent).toContain('Autocaption · 1:23');
    expect(textContent).not.toContain('1:23 · Autocaption');
  });

  it('hides handoffs whose studio flag is off', async () => {
    setFlags('none');
    await mountMenu(makeAsset({ type: 'image' }));
    expect(items().some((i) => i.dataset.testid?.startsWith('row-menu-handoff'))).toBe(false);
  });

  it('moves focus with arrows, wrapping, Home and End', async () => {
    await mountMenu(makeAsset());
    const list = document.body.querySelector('[role="menu"]')!;
    const press = (key: string) =>
      list.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    const all = items();
    press('ArrowDown');
    expect(document.activeElement).toBe(all[1]);
    press('ArrowUp');
    press('ArrowUp');
    expect(document.activeElement).toBe(all[all.length - 1]);
    press('ArrowDown');
    expect(document.activeElement).toBe(all[0]);
    press('End');
    expect(document.activeElement).toBe(all[all.length - 1]);
    press('Home');
    expect(document.activeElement).toBe(all[0]);
  });

  it('lets key steps scroll the capped panel to the focused item', async () => {
    await mountMenu(makeAsset());
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    try {
      for (const key of ['ArrowDown', 'ArrowUp', 'End', 'Home']) {
        document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      }
      expect(focus).toHaveBeenCalledTimes(4);
      expect(focus).not.toHaveBeenCalledWith(expect.objectContaining({ preventScroll: true }));
    } finally {
      focus.mockRestore();
    }
  });

  it('ignores other keys', async () => {
    await mountMenu(makeAsset());
    const event = new KeyboardEvent('keydown', {
      key: 'a',
      bubbles: true,
      cancelable: true,
    });
    document.body.querySelector('[role="menu"]')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(items()[0]);
  });

  it('closes on Tab and returns focus to the trigger', async () => {
    const w = await mountMenu(makeAsset());
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    document.body.querySelector('[role="menu"]')!.dispatchEvent(event);
    await flushPromises();
    expect(event.defaultPrevented).toBe(true);
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(document.activeElement).toBe(anchor);
  });

  it('closes on Escape with focus back on the trigger', async () => {
    const w = await mountMenu(makeAsset());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(document.activeElement).toBe(anchor);
  });

  it('ignores Escape while closed', async () => {
    const w = await mountMenu(makeAsset(), { open: false });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(w.emitted('update:open')).toBeUndefined();
  });

  it('closes on an outside click with focus back on the trigger, but not on the trigger itself', async () => {
    const w = await mountMenu(makeAsset());
    anchor.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    anchor.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    expect(w.emitted('update:open')).toBeUndefined();
    const outside = document.createElement('div');
    document.body.appendChild(outside);
    outside.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    outside.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(document.activeElement).toBe(anchor);
  });

  it('leaves focus on a field the outside click moved it to', async () => {
    const w = await mountMenu(makeAsset());
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    field.focus();
    field.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flushPromises();
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(document.activeElement).toBe(field);
    expect(w.emitted('anchor-lost')).toBeUndefined();
  });

  it('returns focus to the trigger when it is unmounted while open', async () => {
    const w = await mountMenu(makeAsset());
    expect(document.activeElement).toBe(items()[0]);
    w.unmount();
    wrapper = undefined;
    expect(document.activeElement).toBe(anchor);
  });

  it('asks the host for a new focus home when the trigger is gone', async () => {
    const asset = makeAsset();
    const w = await mountMenu(asset);
    anchor.remove();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(w.emitted('update:open')).toEqual([[false]]);
    expect(w.emitted('anchor-lost')).toEqual([[asset]]);
  });

  describe('staying with its trigger', () => {
    const rectAt = (top: number) =>
      ({
        top,
        bottom: top + 34,
        right: 700,
        left: 666,
        width: 34,
        height: 34,
      }) as DOMRect;
    const topOf = () => q('row-menu')!.style.top;

    beforeEach(() => {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: 1000,
      });
      Object.defineProperty(window, 'innerHeight', {
        configurable: true,
        value: 800,
      });
    });

    it('follows the trigger on scroll and closes once it leaves the screen', async () => {
      const rect = vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(rectAt(200));
      const w = await mountMenu(makeAsset());
      expect(topOf()).toBe(`${234 + ANCHOR_GAP_PX}px`);

      rect.mockReturnValue(rectAt(120));
      window.dispatchEvent(new Event('scroll'));
      await flushPromises();
      expect(topOf()).toBe(`${154 + ANCHOR_GAP_PX}px`);

      const focus = vi.spyOn(anchor, 'focus');
      rect.mockReturnValue(rectAt(-80));
      window.dispatchEvent(new Event('scroll'));
      await flushPromises();
      expect(w.emitted('update:open')).toEqual([[false]]);
      expect(document.activeElement).toBe(anchor);
      // Focusing must not pull the page back to where the user scrolled from.
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it.each([
      ['pushes the trigger off screen', () => rectAt(900)],
      ['hides the trigger', () => ({ top: 0, bottom: 0, right: 0, width: 0 }) as DOMRect],
    ])('closes with focus on the trigger when a resize %s', async (_name, rectAfter) => {
      const rect = vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(rectAt(200));
      const w = await mountMenu(makeAsset());
      rect.mockReturnValue(rectAfter());
      window.dispatchEvent(new Event('resize'));
      await flushPromises();
      expect(w.emitted('update:open')).toEqual([[false]]);
      expect(document.activeElement).toBe(anchor);
    });

    it('closes when crossing to desktop hides the trigger', async () => {
      let onChange: ((event: { matches: boolean }) => void) | undefined;
      (window.matchMedia as ReturnType<typeof vi.fn>).mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: (_type: string, listener: typeof onChange) => (onChange = listener),
        removeEventListener: vi.fn(),
      }));
      const rect = vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(rectAt(200));
      const w = await mountMenu(makeAsset());
      rect.mockReturnValue({
        top: 0,
        bottom: 0,
        right: 0,
        width: 0,
      } as DOMRect);
      onChange!({ matches: true });
      await flushPromises();
      expect(w.emitted('update:open')).toEqual([[false]]);
      expect(document.activeElement).toBe(anchor);
    });

    it('ignores scrolling inside the menu itself', async () => {
      const rect = vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(rectAt(200));
      const w = await mountMenu(makeAsset());
      rect.mockReturnValue(rectAt(-80));
      q('row-menu')!.dispatchEvent(new Event('scroll'));
      await flushPromises();
      expect(w.emitted('update:open')).toBeUndefined();
    });

    it('moves to a new trigger while open and marks only that one expanded', async () => {
      vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(rectAt(200));
      const w = await mountMenu(makeAsset());
      expect(anchor.getAttribute('aria-expanded')).toBe('true');

      const other = document.createElement('button');
      vi.spyOn(other, 'getBoundingClientRect').mockReturnValue(rectAt(300));
      await w.setProps({ anchor: other });
      await flushPromises();
      expect(topOf()).toBe(`${334 + ANCHOR_GAP_PX}px`);
      expect(anchor.hasAttribute('aria-expanded')).toBe(false);
      expect(other.getAttribute('aria-expanded')).toBe('true');

      await w.setProps({ open: false });
      expect(other.hasAttribute('aria-expanded')).toBe(false);
    });
  });

  it('marks a favorited asset icon as filled', async () => {
    await mountMenu(makeAsset({ favorite: true }));
    expect(q('row-menu-favorite')!.querySelector('svg')!.getAttribute('fill')).toBe('currentColor');
  });
});

describe('placeMenu', () => {
  const viewport = { width: 1440, height: 900 };
  const width = 320;
  const trigger = (top: number) => ({ top, bottom: top + 34, right: 1200 });

  /** The menu's vertical span on screen, derived from the inline style it gets. */
  function menuSpan(top: number, height: number) {
    const anchor = trigger(top);
    const { style } = placeMenu(anchor, { width, height }, viewport);
    const shown = style.maxHeight ? parseFloat(style.maxHeight) : height;
    const start = style.top
      ? parseFloat(style.top)
      : viewport.height - parseFloat(style.bottom!) - shown;
    return { anchor, start, end: start + shown, style };
  }

  it('opens below, flush to the trigger, when it fits', () => {
    const { anchor, style } = menuSpan(100, 500);
    expect(style.top).toBe(`${anchor.bottom + ANCHOR_GAP_PX}px`);
    expect(style.maxHeight).toBeUndefined();
  });

  it('flips above with its bottom at the trigger top when below has no room', () => {
    const { anchor, end, style } = menuSpan(560, 497);
    expect(style.top).toBeUndefined();
    expect(end).toBe(anchor.top - ANCHOR_GAP_PX);
    expect(style.maxHeight).toBeUndefined();
  });

  it.each([
    ['right-aligns to the trigger', 1200, 1440 - 1200],
    ['shifts right to stay on screen for a trigger near the left edge', 200, 1440 - 12 - 320],
    ['keeps the margin for a trigger at the right edge', 1438, 12],
  ])('%s', (_name, right, expected) => {
    const { style } = placeMenu({ top: 100, bottom: 134, right }, { width, height: 300 }, viewport);
    expect(style.right).toBe(`${expected}px`);
  });

  it('caps the height on the roomier side when neither side fits', () => {
    // 459px free below a trigger at y=389 versus 371px above: below wins, scrolled inside.
    const { anchor, start, end, style } = menuSpan(389, 860);
    expect(style.maxHeight).toBe('459px');
    expect(start).toBe(anchor.bottom + ANCHOR_GAP_PX);
    expect(end).toBe(viewport.height - VIEWPORT_MARGIN_PX);
  });

  it.each([80, 260, 389, 560, 820])('never covers a trigger at y=%i', (top) => {
    for (const height of [200, 497, 760]) {
      const { anchor, start, end } = menuSpan(top, height);
      const overlaps = start < anchor.bottom && end > anchor.top;
      expect(overlaps, `menu ${start}-${end} vs trigger ${anchor.top}-${anchor.bottom}`).toBe(
        false,
      );
      expect(start).toBeGreaterThanOrEqual(VIEWPORT_MARGIN_PX);
      expect(end).toBeLessThanOrEqual(viewport.height - VIEWPORT_MARGIN_PX);
    }
  });
});
