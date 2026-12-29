import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import SizeRuler from '@/components/Tools/SizeRuler.vue';

function mountRuler(size: number, height: number) {
  return mount(SizeRuler, { props: { size, height } });
}

/** Ticks share a track with the mark and carry no id of their own. */
function tickElements(w: ReturnType<typeof mountRuler>) {
  const mark = w.get('[data-testid="size-ruler-mark"]').element;
  return Array.from(mark.parentElement!.children).filter(
    (child) => child !== mark,
  ) as HTMLElement[];
}

describe('SizeRuler', () => {
  it('states the text and video heights for screen readers and on screen', () => {
    const w = mountRuler(50, 1000);

    const ruler = w.get('[data-testid="size-ruler"]');
    expect(ruler.attributes('aria-label')).toBe(
      'The text is 50 pixels tall on a video 1000 pixels tall',
    );
    expect(ruler.findAll(':scope > span').map((span) => span.text())).toEqual(['1000', '50 px']);
  });

  it('draws the mark at true scale, inset 10 pixels from the bottom', () => {
    const w = mountRuler(50, 1000);

    const style = (w.get('[data-testid="size-ruler-mark"]').element as HTMLElement).style;
    expect(style.height).toBe('5%');
    expect(style.bottom).toBe('1%');
  });

  it.each([
    // 1000 / 100 = 10 intervals: 0, 100 ... 1000.
    { height: 1000, count: 11, second: 10 },
    // 240 / 20 = 12 intervals, the most allowed before the step widens.
    { height: 240, count: 13, second: 8.333 },
    // No step fits 12 intervals, so the widest (1000) is used: 0 ... 20000.
    { height: 20_000, count: 21, second: 5 },
  ])('spaces round ticks on a $height pixel video', ({ height, count, second }) => {
    const w = mountRuler(50, height);

    const ticks = tickElements(w);
    expect(ticks).toHaveLength(count);
    expect(ticks[0].style.bottom).toBe('0%');
    expect(ticks[1].style.bottom).toMatch(/%$/);
    expect(parseFloat(ticks[1].style.bottom)).toBeCloseTo(second, 2);
  });
});
