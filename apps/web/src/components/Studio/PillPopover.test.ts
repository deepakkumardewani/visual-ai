import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import PillPopover from '@/components/Studio/PillPopover.vue';
import { TOUCH_WIDTH_QUERY } from '@/utils/touchWidth';

let wrapper: VueWrapper | undefined;
let touch = false;

const pill = () => document.body.querySelector<HTMLButtonElement>('[data-testid="pill-button"]')!;
const popoverPanel = () => document.body.querySelector<HTMLElement>('[role="dialog"]');
const sheet = () => document.body.querySelector<HTMLElement>('[data-testid="bottom-sheet"]');

function stubMatchMedia() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === TOUCH_WIDTH_QUERY ? touch : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  );
}

function mountPill(props: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) {
  wrapper = mount(PillPopover, {
    attachTo: document.body,
    props: {
      name: 'Duration',
      label: '2:00',
      open: false,
      'onUpdate:open': (value: boolean) => wrapper?.setProps({ open: value }),
      ...props,
    },
    slots: {
      default: `<template #default="{ close }"><button type="button" data-testid="option" @click="close">Pick</button></template>`,
      ...slots,
    },
    global: { stubs: { transition: true } },
  });
  return wrapper;
}

describe('PillPopover', () => {
  beforeEach(() => {
    touch = false;
    stubMatchMedia();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  describe('at desktop width', () => {
    it('shows the pill closed with no panel', () => {
      mountPill();

      expect(pill().getAttribute('aria-label')).toBe('Duration: 2:00');
      expect(pill().getAttribute('aria-expanded')).toBe('false');
      expect(popoverPanel()).toBeNull();
    });

    it('opens a non-modal popover on click, headed by the pill name, and wires aria-controls', async () => {
      mountPill();

      pill().click();
      await nextTick();
      await nextTick();

      const panel = popoverPanel()!;
      expect(panel).not.toBeNull();
      expect(pill().getAttribute('aria-expanded')).toBe('true');
      expect(pill().getAttribute('aria-controls')).toBe(panel.id);
      expect(panel.textContent).toContain('Duration');
      expect(panel.textContent).toContain('Pick');
      expect(sheet()).toBeNull();
    });

    it('closes through the slot-provided close and returns the open model to false', async () => {
      mountPill();
      pill().click();
      await nextTick();
      await nextTick();

      document.body.querySelector<HTMLElement>('[data-testid="option"]')!.click();
      await nextTick();

      expect(wrapper!.emitted('update:open')?.at(-1)).toEqual([false]);
      expect(popoverPanel()).toBeNull();
    });

    it('closes on Escape and puts focus back on the pill', async () => {
      mountPill();
      pill().click();
      await nextTick();
      await nextTick();

      popoverPanel()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await nextTick();

      expect(popoverPanel()).toBeNull();
      expect(document.activeElement).toBe(pill());
    });

    it('closes on an outside click', async () => {
      mountPill();
      pill().click();
      await nextTick();
      await nextTick();
      const outside = document.createElement('div');
      document.body.appendChild(outside);

      outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      outside.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await nextTick();

      expect(wrapper!.emitted('update:open')?.at(-1)).toEqual([false]);
    });

    it('does not open while disabled and keeps the reason as the title', async () => {
      mountPill({ disabledReason: 'Pick a model first' });

      pill().click();
      await nextTick();

      expect(popoverPanel()).toBeNull();
      expect(pill().getAttribute('title')).toBe('Pick a model first');
      expect(pill().getAttribute('aria-disabled')).toBe('true');
    });

    it('renders Auto labels and the icon slot', () => {
      mountPill({ auto: true, label: 'length' }, { icon: '<i data-testid="icon" />' });

      expect(pill().getAttribute('aria-label')).toBe('Duration: Auto length');
      expect(document.body.querySelector('[data-testid="icon"]')).not.toBeNull();
    });
  });

  describe('at touch width', () => {
    beforeEach(() => {
      touch = true;
      stubMatchMedia();
    });

    it('opens a bottom sheet with the same content instead of a popover', async () => {
      mountPill();
      expect(sheet()).toBeNull();

      pill().click();
      await nextTick();
      await nextTick();

      expect(sheet()).not.toBeNull();
      expect(sheet()!.getAttribute('aria-label')).toBe('Duration');
      expect(sheet()!.textContent).toContain('Pick');
      expect(sheet()!.textContent).toContain('Duration');
      expect(document.body.querySelector('[data-testid="bottom-sheet-handle"]')).not.toBeNull();
      expect(pill().getAttribute('aria-expanded')).toBe('true');
      expect(pill().getAttribute('aria-controls')).toBe(sheet()!.id);
    });

    it('toggles the sheet closed when the pill is clicked again', async () => {
      mountPill({ open: true });
      await nextTick();

      pill().click();
      await nextTick();

      expect(wrapper!.emitted('update:open')?.at(-1)).toEqual([false]);
      expect(sheet()).toBeNull();
    });

    it('closes through the slot close and the grab handle', async () => {
      mountPill({ open: true });
      await nextTick();
      document.body.querySelector<HTMLElement>('[data-testid="option"]')!.click();
      await nextTick();
      expect(sheet()).toBeNull();

      await wrapper!.setProps({ open: true });
      await nextTick();
      document.body.querySelector<HTMLElement>('[data-testid="bottom-sheet-handle"]')!.click();
      await nextTick();
      expect(sheet()).toBeNull();
    });

    it('does not open while disabled', async () => {
      mountPill({ disabledReason: 'Locked' });

      pill().click();
      await nextTick();

      expect(sheet()).toBeNull();
      expect(pill().getAttribute('title')).toBe('Locked');
    });

    it('renders the icon slot on the pill', () => {
      mountPill({}, { icon: '<i data-testid="icon" />' });

      expect(document.body.querySelector('[data-testid="icon"]')).not.toBeNull();
    });
  });
});
