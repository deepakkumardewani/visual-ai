import { mount, type VueWrapper } from '@vue/test-utils';
import { computed, defineComponent, nextTick, ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useLibrarySelection } from './useLibrarySelection';

const ROW = (id: string) =>
  `<div data-asset-id="${id}"><span class="body">${id}</span>` +
  `<button aria-pressed="false">fav</button></div>`;

let wrapper: VueWrapper | undefined;

function setup(
  options: { enabled?: boolean; overlayOpen?: () => boolean; onEscape?: () => void } = {},
) {
  const shown = ref(['a', 'b', 'c', 'd']);
  const selectedIds = ref<ReadonlySet<string>>(new Set());
  const onStart = vi.fn();
  const played = vi.fn();
  let api!: ReturnType<typeof useLibrarySelection>;
  const Host = defineComponent({
    setup() {
      const list = ref<HTMLElement | null>(null);
      api = useLibrarySelection({
        enabled: () => options.enabled ?? true,
        list,
        shownIds: computed(() => shown.value),
        selectedIds,
        isOverlayOpen: options.overlayOpen ?? (() => false),
        onStart,
        onEscape: options.onEscape,
      });
      return { list, api, played };
    },
    template:
      `<div ref="list" @click.capture="api.onListClick" @click="played">` +
      `${['a', 'b', 'c', 'd', 'hidden'].map(ROW).join('')}<p class="gap">x</p></div>`,
  });
  wrapper = mount(Host, { attachTo: document.body });
  const row = (id: string) => wrapper!.get(`[data-asset-id="${id}"] .body`);
  const active = () => [...api.activeIds.value].sort();
  return { api, row, active, shown, selectedIds, onStart, played, root: wrapper };
}

const press = (target: { element: Element }) =>
  target.element.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

const pressEscape = () =>
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));

describe('useLibrarySelection', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    wrapper?.unmount();
    vi.useRealTimers();
  });

  it('lets a plain click through outside select mode', async () => {
    const { api, row, played } = setup();

    await row('a').trigger('click');

    expect(api.isSelecting.value).toBe(false);
    expect(played).toHaveBeenCalledTimes(1);
  });

  it('hands Esc to the host when it asks for it', () => {
    const onEscape = vi.fn();
    const { api } = setup({ onEscape });
    api.start();

    pressEscape();

    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(api.isSelecting.value).toBe(true);
  });

  it('toggles items by click while selecting, without playing them', async () => {
    const { api, row, active, played } = setup();
    api.start();

    await row('a').trigger('click');
    await row('c').trigger('click');
    await row('a').trigger('click');

    expect(active()).toEqual(['c']);
    expect(played).not.toHaveBeenCalled();
  });

  it('starts selecting on a Shift-click and selects the range to the next one', async () => {
    const { api, row, active, onStart } = setup();

    await row('b').trigger('click', { shiftKey: true });
    await row('d').trigger('click', { shiftKey: true });

    expect(api.isSelecting.value).toBe(true);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(active()).toEqual(['b', 'c', 'd']);
  });

  it('selects a backwards range and keeps what was already selected', async () => {
    const { api, row, active } = setup();
    api.start();
    await row('d').trigger('click');
    await row('c').trigger('click');

    await row('a').trigger('click', { shiftKey: true });

    expect(active()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('falls back to a single toggle when the range anchor is no longer shown', async () => {
    const { api, row, active, shown } = setup();
    api.start();
    await row('a').trigger('click');
    shown.value = ['b', 'c', 'd'];

    await row('c').trigger('click', { shiftKey: true });

    expect(active()).toEqual(['c']);
  });

  it('never acts on an item hidden by a search or filter', async () => {
    const { api, row, active, shown } = setup();
    api.start();
    await row('a').trigger('click');
    await row('b').trigger('click');

    shown.value = ['b'];

    expect(active()).toEqual(['b']);
  });

  it.each([
    ['its favorite control', '[data-asset-id="a"] button'],
    ['the space between items', '.gap'],
    ['an item that is not listed', '[data-asset-id="hidden"] .body'],
  ])('leaves a click on %s alone', async (_name, selector) => {
    const { api, active, played, root } = setup();
    api.start();

    await root.get(selector).trigger('click');

    expect(active()).toEqual([]);
    expect(played).toHaveBeenCalledTimes(1);
  });

  it('does nothing where there is no select mode', async () => {
    const { api, row } = setup({ enabled: false });

    await row('a').trigger('click', { shiftKey: true });
    await nextTick(); // VueUse attaches its listeners after the post-mount flush
    press(row('b'));
    vi.advanceTimersByTime(600);

    expect(api.isSelecting.value).toBe(false);
  });

  it('selects on long-press and swallows the click of its release', async () => {
    const { api, row, active, played } = setup();

    await nextTick(); // VueUse attaches its listeners after the post-mount flush
    press(row('b'));
    vi.advanceTimersByTime(500);
    await row('b').trigger('click');

    expect(api.isSelecting.value).toBe(true);
    expect(active()).toEqual(['b']);
    expect(played).not.toHaveBeenCalled();
  });

  it('forgets the swallowed click at the next press', async () => {
    const { row, active } = setup();
    await nextTick(); // VueUse attaches its listeners after the post-mount flush
    press(row('b'));
    vi.advanceTimersByTime(500);

    press(row('c'));
    await row('c').trigger('click');

    expect(active()).toEqual(['b', 'c']);
  });

  it('exits on Esc and clears the selection', async () => {
    const { api, row, selectedIds } = setup();
    api.start();
    await row('a').trigger('click');

    pressEscape();

    expect(api.isSelecting.value).toBe(false);
    expect([...selectedIds.value]).toEqual([]);
  });

  it('leaves Esc to an open overlay even when it closes itself on the same key', () => {
    let isOpen = true;
    const { api } = setup({ overlayOpen: () => isOpen });
    api.start();
    const closeOverlay = () => (isOpen = false);
    window.addEventListener('keydown', closeOverlay);

    pressEscape();
    window.removeEventListener('keydown', closeOverlay);

    expect(api.isSelecting.value).toBe(true);
  });

  it('ignores an Esc someone else already handled, and other keys', () => {
    const { api } = setup();
    api.start();
    const handled = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    handled.preventDefault();

    window.dispatchEvent(handled);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(api.isSelecting.value).toBe(true);
  });
});
