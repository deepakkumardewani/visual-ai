import type { MediaListSort } from '@visual-ai/shared';
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import SortMenu from './SortMenu.vue';

const OPTIONS: MediaListSort[] = ['newest', 'oldest', 'title', 'longest', 'favorites'];

let wrapper: VueWrapper | undefined;
afterEach(() => wrapper?.unmount());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const trigger = () => wrapper!.get<HTMLButtonElement>('[data-testid="library-sort"]');
const listbox = () => document.body.querySelector<HTMLElement>('[role="listbox"]');
const options = () => Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'));
const focused = () => document.activeElement?.textContent?.trim();

function mountMenu(props: Partial<InstanceType<typeof SortMenu>['$props']> = {}) {
  wrapper = mount(SortMenu, {
    attachTo: document.body,
    props: { sort: 'title', options: OPTIONS, ...props },
    global: { stubs: { transition: true } },
  });
}

async function openMenu() {
  await trigger().trigger('click');
  await settle();
}

async function press(key: string, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  document.activeElement!.dispatchEvent(event);
  await settle();
  return event;
}

describe('SortMenu', () => {
  it('names the pill with the current sort and points at a closed listbox', () => {
    mountMenu();

    expect(trigger().attributes('aria-label')).toBe('Sort: Title A-Z');
    expect(trigger().text()).toBe('Title A-Z');
    expect(trigger().attributes('aria-haspopup')).toBe('listbox');
    expect(trigger().attributes('aria-expanded')).toBe('false');
    expect(listbox()).toBeNull();
  });

  it('lists only the offered sorts with readable labels', async () => {
    mountMenu();
    await openMenu();

    expect(options().map((option) => option.textContent?.trim())).toEqual([
      'Newest',
      'Oldest',
      'Title A-Z',
      'Longest',
      'Favorites first',
    ]);
    expect(trigger().attributes('aria-expanded')).toBe('true');
    expect(trigger().attributes('aria-controls')).toBe(listbox()?.id);
    expect(listbox()?.getAttribute('aria-label')).toBe('Sort');
    expect(listbox()?.closest('[role="dialog"]')).toBeNull();
  });

  it('marks the current sort alone and opens on it', async () => {
    mountMenu();
    await openMenu();

    const selected = options().filter((option) => option.getAttribute('aria-selected') === 'true');
    expect(selected.map((option) => option.textContent?.trim())).toEqual(['Title A-Z']);
    expect(document.activeElement).toBe(selected[0]);
  });

  it('emits the chosen sort, closes and returns focus to the pill', async () => {
    mountMenu();
    await openMenu();

    options()[1].click();
    await settle();

    expect(wrapper!.emitted('change')).toEqual([['oldest']]);
    expect(listbox()).toBeNull();
    expect(document.activeElement).toBe(trigger().element);
  });

  it('closes without emitting when the current sort is chosen again', async () => {
    mountMenu();
    await openMenu();

    options()[2].click();
    await settle();

    expect(wrapper!.emitted('change')).toBeUndefined();
    expect(listbox()).toBeNull();
  });

  it('opens with ArrowDown and moves with the arrows, Home and End', async () => {
    mountMenu();
    trigger().element.focus();
    await press('ArrowDown');
    expect(focused()).toBe('Title A-Z');

    await press('ArrowDown');
    expect(focused()).toBe('Longest');
    await press('ArrowUp');
    expect(focused()).toBe('Title A-Z');
    await press('End');
    expect(focused()).toBe('Favorites first');
    await press('Home');
    expect(focused()).toBe('Newest');
  });

  it('jumps to the option a typed letter starts, but leaves shortcuts alone', async () => {
    mountMenu();
    await openMenu();

    // "l" is also the player's loop key, which skips events that are already handled.
    expect((await press('l')).defaultPrevented).toBe(true);
    expect(focused()).toBe('Longest');
    expect((await press('o', { metaKey: true })).defaultPrevented).toBe(false);
    expect(focused()).toBe('Longest');
  });

  it.each(['Escape', 'Tab'])('%s closes without a choice and returns focus', async (key) => {
    mountMenu();
    await openMenu();

    await press('End');
    const event = await press(key);

    expect(event.defaultPrevented).toBe(true);
    expect(listbox()).toBeNull();
    expect(document.activeElement).toBe(trigger().element);
    expect(wrapper!.emitted('change')).toBeUndefined();
  });

  it.each([
    [true, true],
    [false, false],
  ])('hides the text on phones when iconOnlyOnPhone is %s', (iconOnlyOnPhone, isHidden) => {
    mountMenu({ iconOnlyOnPhone });

    const label = wrapper!.get('[data-testid="library-sort-label"]');
    expect(label.classes().includes('max-md:tw-hidden')).toBe(isHidden);
  });
});
