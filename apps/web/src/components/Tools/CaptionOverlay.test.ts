import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import CaptionOverlay from '@/components/Tools/CaptionOverlay.vue';

const mountAt = (currentTime: number) => mount(CaptionOverlay, { props: { currentTime } });

type Overlay = ReturnType<typeof mountAt>;

const caption = (w: Overlay) => w.get('p').text().replace(/\s+/g, ' ');
const lit = (w: Overlay) => w.findAll('.word--spoken').map((word) => word.text());

const FIRST_LINE = 'Your words go here';
const SECOND_LINE = 'one line at a time';

describe('CaptionOverlay', () => {
  it.each([
    [0, FIRST_LINE, 'Your'],
    [0.49, FIRST_LINE, 'Your'],
    [0.5, FIRST_LINE, 'words'],
    [1.5, FIRST_LINE, 'here'],
    [2, SECOND_LINE, 'one'],
    [4, SECOND_LINE, 'time'],
    [4.5, FIRST_LINE, 'Your'],
    [63, FIRST_LINE, 'Your'],
  ])('at %f s shows "%s" with only "%s" lit', (seconds, line, word) => {
    const w = mountAt(seconds);

    expect(caption(w)).toBe(line);
    expect(lit(w)).toEqual([word]);
  });

  it('moves to the next sample line as the video plays', async () => {
    const w = mountAt(1.5);

    await w.setProps({ currentTime: 2.5 });

    expect(caption(w)).toBe(SECOND_LINE);
    expect(lit(w)).toEqual(['line']);
  });

  it('is hidden from assistive technology, since the words are only a sample', () => {
    const w = mountAt(0);

    expect(w.get('[data-testid="caption-overlay"]').attributes('aria-hidden')).toBe('true');
  });
});
