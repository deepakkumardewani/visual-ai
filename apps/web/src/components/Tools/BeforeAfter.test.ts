import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import BeforeAfter from '@/components/Tools/BeforeAfter.vue';

/** A 200px wide box starting at x=100, so clientX 150 is 25% across. */
const BOX = { left: 100, width: 200 };

let wrapper: VueWrapper | undefined;

function mountCompare(props: Record<string, unknown> = {}, boxWidth = BOX.width) {
  wrapper = mount(BeforeAfter, {
    props: { beforeSrc: 'before.png', afterSrc: 'after.png', ...props },
    attachTo: document.body,
  });
  const root = wrapper.element as HTMLElement;
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({
    left: BOX.left,
    width: boxWidth,
  } as DOMRect);
  root.setPointerCapture = vi.fn();
  return wrapper;
}

const knob = (w: VueWrapper) => w.get('[data-testid="before-after-knob"]');
const position = (w: VueWrapper) => knob(w).attributes('aria-valuenow');
const afterLayer = (w: VueWrapper) => w.get('[data-testid="before-after-after"]');

async function pointer(w: VueWrapper, type: string, init: PointerEventInit = {}) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerId: 7,
    ...init,
  });
  w.element.dispatchEvent(event);
  await nextTick();
  return event;
}

async function press(w: VueWrapper, key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  knob(w).element.dispatchEvent(event);
  await nextTick();
  return event;
}

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.restoreAllMocks();
});

describe('BeforeAfter content', () => {
  it('shows both pictures with default names and a centred slider', () => {
    const w = mountCompare();

    const images = w.findAll('img').map((img) => [img.attributes('src'), img.attributes('alt')]);
    expect(images).toEqual([
      ['before.png', 'Before'],
      ['after.png', 'After'],
    ]);
    expect(knob(w).attributes('aria-label')).toBe('Compare before and after');
    expect(knob(w).attributes('aria-valuemin')).toBe('0');
    expect(knob(w).attributes('aria-valuemax')).toBe('100');
    expect(position(w)).toBe('50');
    expect(knob(w).attributes('aria-valuetext')).toBe('50% before');
    expect(afterLayer(w).attributes('style')).toContain('inset(0 0 0 50%)');
  });

  it('uses custom alt text, slider name and labels', () => {
    const w = mountCompare({
      beforeAlt: 'Your sketch',
      afterAlt: 'The painting',
      label: 'Compare sketch and painting',
      beforeLabel: 'Sketch',
      afterLabel: 'Result',
      beforeClass: 'tw-mix-blend-multiply',
    });

    expect(w.findAll('img').map((img) => img.attributes('alt'))).toEqual([
      'Your sketch',
      'The painting',
    ]);
    expect(w.findAll('img')[0].classes()).toContain('tw-mix-blend-multiply');
    expect(knob(w).attributes('aria-label')).toBe('Compare sketch and painting');
    expect(knob(w).attributes('aria-valuetext')).toBe('50% sketch');
    expect(w.text()).toContain('Sketch');
    expect(w.text()).toContain('Result');
  });

  it('reveals the after picture only once it has loaded', async () => {
    const w = mountCompare();
    expect(afterLayer(w).classes()).toContain('tw-opacity-0');

    await w.findAll('img')[1].trigger('load');

    expect(afterLayer(w).classes()).toContain('tw-opacity-100');
  });

  it('hides the after layer again while a new result loads', async () => {
    const w = mountCompare();
    await w.findAll('img')[1].trigger('load');

    await w.setProps({ afterSrc: 'after-2.png' });

    expect(afterLayer(w).classes()).toContain('tw-opacity-0');
  });

  it('reports an after picture that cannot load', async () => {
    const w = mountCompare();

    await w.findAll('img')[1].trigger('error');

    expect(w.emitted('error')).toHaveLength(1);
  });
});

describe('BeforeAfter pointer', () => {
  it('jumps to the pressed point, focuses the knob and captures the pointer', async () => {
    const w = mountCompare();

    const down = await pointer(w, 'pointerdown', { clientX: 150 });

    expect(position(w)).toBe('25');
    expect(afterLayer(w).attributes('style')).toContain('inset(0 0 0 25%)');
    expect(down.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(knob(w).element);
    expect((w.element as HTMLElement).setPointerCapture).toHaveBeenCalledWith(7);
  });

  it('follows the pointer while dragging', async () => {
    const w = mountCompare();
    await pointer(w, 'pointerdown', { clientX: 150 });

    await pointer(w, 'pointermove', { clientX: 250 });

    expect(position(w)).toBe('75');
  });

  it.each([
    [0, '0'],
    [999, '100'],
  ])('stops at the edge when dragged to x=%i', async (clientX, expected) => {
    const w = mountCompare();
    await pointer(w, 'pointerdown', { clientX: 150 });

    await pointer(w, 'pointermove', { clientX });

    expect(position(w)).toBe(expected);
  });

  it('ignores a pointer that moves without being pressed', async () => {
    const w = mountCompare();

    await pointer(w, 'pointermove', { clientX: 150 });

    expect(position(w)).toBe('50');
  });

  it.each(['pointerup', 'pointercancel'])('stops following after %s', async (end) => {
    const w = mountCompare();
    await pointer(w, 'pointerdown', { clientX: 150 });

    await pointer(w, end);
    await pointer(w, 'pointermove', { clientX: 250 });

    expect(position(w)).toBe('25');
  });

  it('ignores a secondary button press', async () => {
    const w = mountCompare();

    const down = await pointer(w, 'pointerdown', { clientX: 150, button: 2 });
    await pointer(w, 'pointermove', { clientX: 250 });

    expect(position(w)).toBe('50');
    expect(down.defaultPrevented).toBe(false);
  });

  it('holds still when the picture has no width yet', async () => {
    const w = mountCompare({}, 0);

    await pointer(w, 'pointerdown', { clientX: 150 });

    expect(position(w)).toBe('50');
  });
});

describe('BeforeAfter keyboard', () => {
  it.each([
    ['ArrowLeft', '48'],
    ['ArrowDown', '48'],
    ['ArrowRight', '52'],
    ['ArrowUp', '52'],
    ['PageDown', '40'],
    ['PageUp', '60'],
    ['Home', '0'],
    ['End', '100'],
  ])('moves the divider from 50 with %s to %s', async (key, expected) => {
    const w = mountCompare();

    const event = await press(w, key);

    expect(position(w)).toBe(expected);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not move past either end', async () => {
    const w = mountCompare();

    await press(w, 'End');
    await press(w, 'ArrowRight');
    expect(position(w)).toBe('100');
    await press(w, 'Home');
    await press(w, 'PageDown');
    expect(position(w)).toBe('0');
  });

  it('leaves other keys to the browser', async () => {
    const w = mountCompare();

    const event = await press(w, 'Tab');

    expect(position(w)).toBe('50');
    expect(event.defaultPrevented).toBe(false);
  });
});
