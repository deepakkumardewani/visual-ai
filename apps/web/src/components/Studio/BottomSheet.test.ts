import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import BottomSheet from '@/components/Studio/BottomSheet.vue';

let wrapper: VueWrapper | undefined;

const sheet = () => document.body.querySelector<HTMLElement>('[data-testid="bottom-sheet"]');
const scrim = () => document.body.querySelector<HTMLElement>('[data-testid="bottom-sheet-scrim"]');
const handle = () =>
  document.body.querySelector<HTMLElement>('[data-testid="bottom-sheet-handle"]');

function mountSheet(
  props: Record<string, unknown> = {},
  slot = '<button type="button" data-testid="first">One</button><button type="button">Two</button>',
) {
  wrapper = mount(BottomSheet, {
    attachTo: document.body,
    props: {
      label: 'Duration',
      open: false,
      'onUpdate:open': (value: boolean) => wrapper?.setProps({ open: value }),
      ...props,
    },
    slots: { default: slot },
    global: { stubs: { transition: true } },
  });
  return wrapper;
}

async function openSheet() {
  await wrapper!.setProps({ open: true });
  await nextTick();
  await nextTick();
}

describe('BottomSheet', () => {
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
  });

  it('renders nothing while closed', () => {
    mountSheet();

    expect(sheet()).toBeNull();
    expect(scrim()).toBeNull();
  });

  it('opens as a labelled modal dialog with a grab handle and slotted content', async () => {
    mountSheet({ panelId: 'pill-sheet-9' });
    await openSheet();

    const dialog = sheet()!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('Duration');
    expect(dialog.id).toBe('pill-sheet-9');
    expect(handle()!.getAttribute('aria-label')).toBe('Close Duration');
    expect(dialog.textContent).toContain('One');
    expect(scrim()).not.toBeNull();
  });

  it('applies the default body class and lets bodyClass replace it', async () => {
    mountSheet();
    await openSheet();
    expect(sheet()!.innerHTML).toContain('tw-px-3 tw-pb-6');

    await wrapper!.setProps({ bodyClass: 'custom-body' });
    expect(sheet()!.innerHTML).toContain('custom-body');
    expect(sheet()!.innerHTML).not.toContain('tw-px-3 tw-pb-6');
  });

  it('closes when the scrim is clicked', async () => {
    mountSheet();
    await openSheet();

    scrim()!.click();
    await nextTick();

    expect(wrapper!.emitted('update:open')?.at(-1)).toEqual([false]);
    expect(sheet()).toBeNull();
  });

  it('closes when the handle is clicked', async () => {
    mountSheet();
    await openSheet();

    handle()!.click();
    await nextTick();

    expect(wrapper!.emitted('update:open')?.at(-1)).toEqual([false]);
  });

  it('exposes close to the slot', async () => {
    mountSheet(
      {},
      '<template #default="{ close }"><button data-testid="slot-close" @click="close">x</button></template>',
    );
    await openSheet();

    document.body.querySelector<HTMLElement>('[data-testid="slot-close"]')!.click();
    await nextTick();

    expect(wrapper!.emitted('update:open')?.at(-1)).toEqual([false]);
  });

  it('closes on Escape while open', async () => {
    mountSheet();
    await openSheet();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();

    expect(wrapper!.emitted('update:open')?.at(-1)).toEqual([false]);
  });

  it('ignores Escape while closed', async () => {
    mountSheet();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await nextTick();

    expect(wrapper!.emitted('update:open')).toBeUndefined();
  });

  it('moves focus to the first focusable element (the grab handle) on open', async () => {
    mountSheet();
    await openSheet();

    expect(document.activeElement).toBe(handle());
  });

  it('returns focus to the element that opened it on close', async () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    mountSheet();
    await openSheet();
    expect(document.activeElement).not.toBe(opener);

    await wrapper!.setProps({ open: false });
    await nextTick();

    expect(document.activeElement).toBe(opener);
  });

  it('returns focus to the rebuilt opener when the page was replaced behind the open sheet', async () => {
    const PANEL_ID = 'duration-sheet';
    const addOpener = () => {
      const opener = document.createElement('button');
      opener.setAttribute('aria-controls', PANEL_ID);
      document.body.appendChild(opener);
      return opener;
    };
    const opener = addOpener();
    opener.focus();
    mountSheet({ panelId: PANEL_ID });
    await openSheet();
    opener.remove();
    const rebuilt = addOpener();

    await wrapper!.setProps({ open: false });
    await nextTick();

    expect(document.activeElement).toBe(rebuilt);
  });

  it('closes cleanly when nothing specific had focus on open', async () => {
    mountSheet();
    await openSheet();
    (document.activeElement as HTMLElement).blur();

    await wrapper!.setProps({ open: false });
    await nextTick();

    expect(sheet()).toBeNull();
  });

  it('restores no focus when nothing focusable-by-element held focus at open', async () => {
    const spy = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(null);
    mountSheet();
    await openSheet();
    spy.mockRestore();

    await wrapper!.setProps({ open: false });
    await nextTick();

    expect(sheet()).toBeNull();
    expect(document.activeElement).not.toBeNull();
  });

  it('survives being closed before the open focus step runs', async () => {
    mountSheet();

    await wrapper!.setProps({ open: true });
    await wrapper!.setProps({ open: false });
    await nextTick();

    expect(sheet()).toBeNull();
  });
});
