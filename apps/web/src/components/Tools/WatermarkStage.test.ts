import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import BeforeAfter from '@/components/Tools/BeforeAfter.vue';
import WatermarkStage from '@/components/Tools/WatermarkStage.vue';

interface Place {
  left: number;
  top: number;
}

/** A 1000x500 photo at the page origin and a 100x50 mark. */
const PHOTO = { left: 0, top: 0, width: 1000, height: 500 };
const MARK_SIZE = { width: 100, height: 50 };
/** Where an edge-anchored mark sits: 4% in from the sides, 6% from top and bottom. */
const BOTTOM_RIGHT: Place = { left: 860, top: 420 };
const CENTER: Place = { left: 450, top: 225 };

let wrapper: VueWrapper | undefined;
/** The mark's on-screen place, decided per test from the anchor it is currently on. */
let markPlace: (anchor: string) => Place;
/** The mark's transform each time it was measured, to see where a glide started from. */
let measured: string[];

beforeEach(() => {
  markPlace = () => CENTER;
  measured = [];
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const el = this as HTMLElement;
    if (el.dataset.testid === 'watermark-preview') return PHOTO as DOMRect;
    measured.push(el.style.transform);
    return { ...MARK_SIZE, ...markPlace(el.dataset.position ?? '') } as DOMRect;
  });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.restoreAllMocks();
});

function mountStage(props: Record<string, unknown> = {}) {
  const w: VueWrapper = mount(WatermarkStage, {
    props: {
      src: 'photo.png',
      alt: 'Your photo',
      text: 'My mark',
      scale: 0.2,
      opacity: 0.65,
      view: 'edit',
      position: 'center',
      'onUpdate:position': (position: string) => void w.setProps({ position }),
      ...props,
    },
    attachTo: document.body,
  });
  wrapper = w;
  const mark = w.find('[data-testid="watermark-mark"]');
  if (mark.exists()) (mark.element as HTMLElement).setPointerCapture = vi.fn();
  return w;
}

const mark = (w: VueWrapper) => w.get('[data-testid="watermark-mark"]');
const markElement = (w: VueWrapper) => mark(w).element as HTMLElement;
const anchorOf = (w: VueWrapper) => mark(w).attributes('data-position');
const hint = (w: VueWrapper) => w.get('.stage-room > span');
const dots = (w: VueWrapper) => w.findAll('[data-testid="watermark-anchors"] > span');
const litDots = (w: VueWrapper) =>
  dots(w).flatMap((dot, index) => (dot.classes().includes('tw-bg-accent') ? [index] : []));
const guides = (w: VueWrapper) => w.get('[data-testid="watermark-anchors"]').classes();

function send(w: VueWrapper, type: string, init: PointerEventInit = {}) {
  markElement(w).dispatchEvent(
    new PointerEvent(type, { bubbles: true, button: 0, pointerId: 3, ...init }),
  );
}

async function pointer(w: VueWrapper, type: string, init: PointerEventInit = {}) {
  send(w, type, init);
  await flushPromises();
}

/** Presses the centred mark and drags it to the bottom-right corner. */
async function dragToBottomRight(w: VueWrapper) {
  markPlace = () => BOTTOM_RIGHT;
  await pointer(w, 'pointerdown', { clientX: 500, clientY: 250 });
  await pointer(w, 'pointermove', { clientX: 910, clientY: 445 });
}

async function press(w: VueWrapper, key: string) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  markElement(w).dispatchEvent(event);
  await flushPromises();
  return event;
}

describe('WatermarkStage live preview', () => {
  it('shows the photo with the text on its anchor, named for screen readers', () => {
    const w = mountStage({ position: 'top-left' });

    expect(w.get('img').attributes()).toMatchObject({ src: 'photo.png', alt: 'Your photo' });
    expect(mark(w).text()).toBe('My mark');
    expect(mark(w).attributes('aria-label')).toBe(
      'Watermark, top left. Drag or use arrow keys to move',
    );
    expect(markElement(w).style.left).toBe('4%');
    expect(markElement(w).style.top).toBe('6%');
    expect(dots(w)).toHaveLength(9);
    expect(guides(w)).toContain('tw-opacity-0');
    expect(hint(w).text()).toBe('Drag to place');
  });

  it('follows the text, size and opacity controls', async () => {
    const w = mountStage();
    const text = w.get('[data-testid="watermark-mark-text"]');
    const style = (text.element as HTMLElement).style;
    // happy-dom drops container units, so record what is written instead of reading it back.
    const sizes: string[] = [];
    Object.defineProperty(style, 'fontSize', {
      get: () => sizes.at(-1) ?? '',
      set: (size: string) => sizes.push(size),
      configurable: true,
    });

    await w.setProps({ text: 'New words', scale: 0.5, opacity: 0.3 });

    expect(text.text()).toBe('New words');
    expect(sizes.at(-1)).toBe('15cqw');
    expect(style.opacity).toBe('0.3');
  });

  it.each(['', '   '])('shows no mark or hint for the text "%s"', (text) => {
    const w = mountStage({ text });

    expect(w.find('[data-testid="watermark-mark"]').exists()).toBe(false);
    expect(w.text()).not.toContain('Drag to place');
  });

  it('takes the shape of the loaded photo', async () => {
    const w = mountStage();
    const img = w.get('img');
    Object.defineProperty(img.element, 'naturalWidth', { value: 600 });
    Object.defineProperty(img.element, 'naturalHeight', { value: 400 });

    await img.trigger('load');

    const photo = w.get('[data-testid="watermark-preview"]').element as HTMLElement;
    expect(photo.style.getPropertyValue('--ratio')).toBe('1.5');
  });

  it('keeps the 16:9 shape when the photo reports no size', async () => {
    const w = mountStage();

    await w.get('img').trigger('load');

    const photo = w.get('[data-testid="watermark-preview"]').element as HTMLElement;
    expect(Number(photo.style.getPropertyValue('--ratio'))).toBeCloseTo(1.7778, 4);
  });

  it.each([
    ['top-center', true],
    ['bottom-center', false],
  ])('keeps the hint clear of a mark at %s', (position, moved) => {
    const w = mountStage({ position });

    expect(hint(w).classes().includes('max-lg:tw-bottom-3.5')).toBe(moved);
  });
});

describe('WatermarkStage dragging', () => {
  it('follows the pointer and names the anchor it will snap to', async () => {
    const w = mountStage();

    await dragToBottomRight(w);

    expect(
      (w.get('[data-testid="watermark-mark"]').element as HTMLElement).style.transform,
    ).toContain('translate(410px, 195px)');
    expect(hint(w).text()).toBe('Snaps to bottom right');
    expect(litDots(w)).toEqual([8]);
    expect(guides(w)).toContain('tw-opacity-100');
    expect(markElement(w).setPointerCapture).toHaveBeenCalledWith(3);
  });

  it('snaps to the nearest anchor on release and hides the guides', async () => {
    const w = mountStage();
    await dragToBottomRight(w);

    await pointer(w, 'pointerup', { clientX: 910, clientY: 445 });

    expect(w.emitted('update:position')).toEqual([['bottom-right']]);
    expect(anchorOf(w)).toBe('bottom-right');
    expect(litDots(w)).toEqual([]);
    expect(guides(w)).toContain('tw-opacity-0');
    expect(hint(w).text()).toBe('Drag to place');
    expect(markElement(w).style.transform).toContain('translate(0px, 0px)');
  });

  it('glides onto the anchor from where it was dropped', async () => {
    const w = mountStage();
    await dragToBottomRight(w);
    markPlace = (anchor) => (anchor === 'bottom-right' ? BOTTOM_RIGHT : { left: 850, top: 405 });

    await pointer(w, 'pointerup', { clientX: 900, clientY: 430 });

    expect(measured.at(-1)).toContain('translate(-10px, -15px)');
    expect(markElement(w).style.transform).toContain('translate(0px, 0px)');
    expect(mark(w).classes()).toContain('mark--settling');
  });

  it('does not glide when the mark is already in place', async () => {
    const w = mountStage();
    await dragToBottomRight(w);

    await pointer(w, 'pointerup', { clientX: 910, clientY: 445 });

    expect(mark(w).classes()).not.toContain('mark--settling');
  });

  it('returns to its anchor when the drag is cancelled', async () => {
    const w = mountStage();
    await dragToBottomRight(w);

    await pointer(w, 'pointercancel');

    expect(anchorOf(w)).toBe('center');
    expect(markElement(w).style.transform).toContain('translate(0px, 0px)');
    expect(hint(w).text()).toBe('Drag to place');
    expect(guides(w)).toContain('tw-opacity-0');
  });

  it.each([
    ['the view changes', { view: 'before' }, { view: 'edit' }],
    ['the text is emptied', { text: '' }, { text: 'My mark' }],
  ])('drops the drag when %s before the release', async (_, hide, show) => {
    const w = mountStage();
    await dragToBottomRight(w);

    await w.setProps(hide);
    expect(guides(w)).toContain('tw-opacity-0');

    await w.setProps(show);
    await pointer(w, 'pointermove', { clientX: 600, clientY: 300 });

    expect(anchorOf(w)).toBe('center');
    expect(markElement(w).style.transform).toContain('translate(0px, 0px)');
    expect(hint(w).text()).toBe('Drag to place');
    expect(litDots(w)).toEqual([]);
  });

  it('does not light an anchor again when the release overtakes the last move', async () => {
    const w = mountStage();
    markPlace = () => BOTTOM_RIGHT;
    await pointer(w, 'pointerdown', { clientX: 500, clientY: 250 });

    send(w, 'pointermove', { clientX: 910, clientY: 445 });
    send(w, 'pointerup', { clientX: 910, clientY: 445 });
    await flushPromises();

    expect(anchorOf(w)).toBe('bottom-right');
    expect(litDots(w)).toEqual([]);
    expect(hint(w).text()).toBe('Drag to place');
  });

  it.each(['pointermove', 'pointerup', 'pointercancel'])(
    'ignores %s without a press',
    async (type) => {
      const w = mountStage();
      markPlace = () => BOTTOM_RIGHT;

      await pointer(w, type, { clientX: 910, clientY: 445 });

      expect(w.emitted('update:position')).toBeUndefined();
      expect(markElement(w).style.transform).toContain('translate(0px, 0px)');
      expect(hint(w).text()).toBe('Drag to place');
    },
  );

  it('ignores a secondary button press', async () => {
    const w = mountStage();

    await pointer(w, 'pointerdown', { button: 2, clientX: 500, clientY: 250 });
    await pointer(w, 'pointermove', { clientX: 910, clientY: 445 });

    expect(guides(w)).toContain('tw-opacity-0');
    expect(markElement(w).style.transform).toContain('translate(0px, 0px)');
  });
});

describe('WatermarkStage keyboard', () => {
  it.each([
    ['ArrowLeft', 'center-left'],
    ['ArrowRight', 'center-right'],
    ['ArrowUp', 'top-center'],
    ['ArrowDown', 'bottom-center'],
  ])('moves from the center with %s to %s', async (key, expected) => {
    const w = mountStage();

    const event = await press(w, key);

    expect(anchorOf(w)).toBe(expected);
    expect(event.defaultPrevented).toBe(true);
  });

  it('stays put at the edge of the grid', async () => {
    const w = mountStage({ position: 'top-left' });

    await press(w, 'ArrowLeft');

    expect(anchorOf(w)).toBe('top-left');
  });

  it('leaves other keys to the browser', async () => {
    const w = mountStage();

    const event = await press(w, 'Tab');

    expect(event.defaultPrevented).toBe(false);
    expect(w.emitted('update:position')).toBeUndefined();
  });
});

describe('WatermarkStage views', () => {
  it('shows the bare photo in the before view', () => {
    const w = mountStage({ view: 'before', resultUrl: 'result.png' });

    expect(w.find('[data-testid="watermark-mark"]').exists()).toBe(false);
    expect(w.findComponent(BeforeAfter).exists()).toBe(false);
    expect(w.findAll('img').map((img) => img.attributes('src'))).toEqual(['photo.png']);
  });

  it('compares the finished file with the photo in the result view', () => {
    const w = mountStage({ view: 'result', resultUrl: 'result.png' });

    expect(w.findComponent(BeforeAfter).props()).toMatchObject({
      beforeSrc: 'photo.png',
      afterSrc: 'result.png',
      beforeAlt: 'Your photo',
      afterAlt: 'Your photo with the watermark',
    });
    expect(w.find('[data-testid="watermark-mark"]').exists()).toBe(false);
  });

  it('shows no comparison until there is a finished file', () => {
    const w = mountStage({ view: 'result' });

    expect(w.findComponent(BeforeAfter).exists()).toBe(false);
  });

  it('reports a finished file that cannot load', async () => {
    const w = mountStage({ view: 'result', resultUrl: 'result.png' });

    await w.get('img[src="result.png"]').trigger('error');

    expect(w.emitted('result-error')).toHaveLength(1);
  });
});
