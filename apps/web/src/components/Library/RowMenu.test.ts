import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FeatureType, type MediaAssetDto } from '@visual-ai/shared';

import type { HandoffTarget } from '@/composables/useStudioHandoff';
import { setFlags } from '@/test/flagsMock';
import { APP_SURFACE } from '@/utils/dashboardRoutes';

import RowMenu from './RowMenu.vue';
import { ANCHOR_GAP_PX, VIEWPORT_MARGIN_PX, placeMenu, rowMenuGroups } from './rowMenu';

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

const TARGET: HandoffTarget = { label: 'Autocaption', routeName: 'tools-autocaption' };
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
    expect(copy(makeAsset({ lyrics: 'la' }))).toBe('Style and lyrics to clipboard');
    expect(copy(makeAsset())).toBe('The prompt to clipboard');
  });

  it.each([
    [{ feature: FeatureType.SONG }, 'Reuse in Song studio'],
    [{ feature: FeatureType.SPEECH }, 'Reuse in Speech studio'],
    [{ feature: 'music' }, 'Reuse in Music studio'],
    [{ type: 'video', feature: 'text-to-video' }, 'Reuse in Video studio'],
    [{ type: 'image', feature: 'text-to-image' }, 'Reuse in Image studio'],
  ])('labels reuse for %j', (overrides, label) => {
    const reuse = rowMenuGroups(makeAsset(overrides as Partial<MediaAssetDto>), [])[1].find(
      (i) => i.id === 'reuse',
    );
    expect(reuse?.label).toBe(label);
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
      makeAsset({ type: 'image', feature: 'text-to-image' as never, durationSec: undefined }),
    );
    const menu = q('row-menu')!;
    expect(menu.querySelector('img')).toBeNull();
    expect(menu.textContent).toContain('Image · unknown-model');
  });

  it('focuses the first item on open', async () => {
    await mountMenu(makeAsset());
    expect(document.activeElement).toBe(items()[0]);
  });

  it('places the panel under the trigger, right-aligned', async () => {
    anchor.getBoundingClientRect = () =>
      ({ top: 100, bottom: 130, right: 900, left: 860 }) as DOMRect;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1000 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    await mountMenu(makeAsset());
    const style = q('row-menu')!.style;
    expect(style.top).toBe('136px');
    expect(style.right).toBe('100px');
  });

  it('flips above the trigger when there is no room below', async () => {
    anchor.getBoundingClientRect = () =>
      ({ top: 700, bottom: 730, right: 990, left: 950 }) as DOMRect;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1000 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 740 });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      value: 200,
    });
    try {
      await mountMenu(makeAsset());
      const style = q('row-menu')!.style;
      // Bottom edge sits 6px above the trigger's top (740 - 700 + 6).
      expect(style.top).toBe('');
      expect(style.bottom).toBe('46px');
      expect(style.right).toBe('12px');
      expect(style.getPropertyValue('--row-menu-enter-y')).toBe('-0.5rem');
    } finally {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetHeight;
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
      [{ label: 'Video watermark', routeName: APP_SURFACE.TOOLS_VIDEO_WATERMARK }, asset],
    ]);
    expect(w.emitted('action')).toBeUndefined();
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

  it('ignores other keys', async () => {
    await mountMenu(makeAsset());
    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    document.body.querySelector('[role="menu"]')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(items()[0]);
  });

  it('closes on Tab and returns focus to the trigger', async () => {
    const w = await mountMenu(makeAsset());
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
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

  it('closes on an outside click without stealing focus, but not on the trigger', async () => {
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
  });

  it('marks a favorited asset icon as filled', async () => {
    await mountMenu(makeAsset({ favorite: true }));
    expect(q('row-menu-favorite')!.querySelector('svg')!.getAttribute('fill')).toBe('currentColor');
  });
});

describe('placeMenu', () => {
  const viewport = { width: 1440, height: 900 };
  const trigger = (top: number) => ({ top, bottom: top + 34, right: 1200 });

  /** The menu's vertical span on screen, derived from the inline style it gets. */
  function menuSpan(top: number, height: number) {
    const anchor = trigger(top);
    const { style } = placeMenu(anchor, height, viewport);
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
    expect(placeMenu(anchor, 497, viewport).side).toBe('above');
    expect(end).toBe(anchor.top - ANCHOR_GAP_PX);
    expect(style.maxHeight).toBeUndefined();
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
