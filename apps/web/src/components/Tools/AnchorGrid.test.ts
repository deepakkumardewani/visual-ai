import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';

import AnchorGrid from '@/components/Tools/AnchorGrid.vue';

import type { ImageWatermarkPosition } from '@visual-ai/shared';

let wrapper: VueWrapper | undefined;

function mountGrid(
  modelValue: ImageWatermarkPosition = 'center',
  props: { size?: 'sm' | 'lg'; label?: string } = {},
) {
  wrapper = mount(AnchorGrid, {
    attachTo: document.body,
    props: {
      ...props,
      modelValue,
      'onUpdate:modelValue': (value: ImageWatermarkPosition) =>
        wrapper?.setProps({ modelValue: value }),
    },
  });
  return wrapper;
}

const option = (w: VueWrapper, position: ImageWatermarkPosition) =>
  w.get(`[data-testid="watermark-position-${position}"]`);
const checked = (w: VueWrapper) =>
  w.findAll('[aria-checked="true"]').map((radio) => radio.attributes('aria-label'));

async function press(w: VueWrapper, key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  w.element.dispatchEvent(event);
  await nextTick();
  await nextTick();
  return event;
}

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe('AnchorGrid', () => {
  it('offers the nine positions in reading order', () => {
    const w = mountGrid();

    expect(w.findAll('[role="radio"]').map((radio) => radio.attributes('aria-label'))).toEqual([
      'top left',
      'top center',
      'top right',
      'center left',
      'center',
      'center right',
      'bottom left',
      'bottom center',
      'bottom right',
    ]);
  });

  it('has a default group name', () => {
    const w = mountGrid();

    expect(w.get('[role="radiogroup"]').attributes('aria-label')).toBe('Watermark position');
  });

  it('accepts a custom group name', () => {
    const w = mountGrid('center', { label: 'Logo position' });

    expect(w.get('[role="radiogroup"]').attributes('aria-label')).toBe('Logo position');
  });

  it('checks only the chosen position and makes it the single tab stop', () => {
    const w = mountGrid('top-right');

    expect(checked(w)).toEqual(['top right']);
    const tabbable = w.findAll('[tabindex="0"]');
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0].attributes('aria-label')).toBe('top right');
    expect(w.findAll('[tabindex="-1"]')).toHaveLength(8);
  });

  it('chooses the clicked position', async () => {
    const w = mountGrid();

    await option(w, 'bottom-left').trigger('click');

    expect(w.emitted('update:modelValue')).toEqual([['bottom-left']]);
    expect(checked(w)).toEqual(['bottom left']);
  });

  it.each([
    ['ArrowLeft', 'center-left'],
    ['ArrowRight', 'center-right'],
    ['ArrowUp', 'top-center'],
    ['ArrowDown', 'bottom-center'],
  ] as const)('moves the choice and focus with %s to %s', async (key, expected) => {
    const w = mountGrid('center');

    const event = await press(w, key);

    expect(w.emitted('update:modelValue')).toEqual([[expected]]);
    expect(document.activeElement).toBe(option(w, expected).element);
    expect(event.defaultPrevented).toBe(true);
  });

  it('stays at the edge of the grid instead of wrapping', async () => {
    const w = mountGrid('top-left');

    await press(w, 'ArrowLeft');
    await press(w, 'ArrowUp');

    expect(checked(w)).toEqual(['top left']);
  });

  it('leaves other keys to the browser', async () => {
    const w = mountGrid();

    const event = await press(w, 'Tab');

    expect(w.emitted('update:modelValue')).toBeUndefined();
    expect(event.defaultPrevented).toBe(false);
  });

  it('draws compact targets by default', () => {
    const w = mountGrid();

    expect(option(w, 'center').classes()).toContain('tw-h-6');
  });

  it('draws touch-sized targets at the large size', () => {
    const w = mountGrid('center', { size: 'lg' });

    expect(option(w, 'center').classes()).toContain('tw-h-12');
  });
});
