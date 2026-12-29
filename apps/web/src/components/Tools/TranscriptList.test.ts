import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import TranscriptList from '@/components/Tools/TranscriptList.vue';

const LINE_HEIGHT = 50;
const BOX_HEIGHT = 100;

const THREE_LINES = [
  { start: 2, end: 4, text: 'Hello there.' },
  { start: 5, end: 7, text: 'Welcome back.' },
  { start: 65, end: 70, text: 'Goodbye now.' },
];

const manyLines = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ start: i, end: i + 1, text: `Line ${i}` }));

let wrapper: VueWrapper | undefined;

function mountList(currentTime: number, lines = THREE_LINES) {
  const w = mount(TranscriptList, { props: { lines, currentTime }, attachTo: document.body });
  wrapper = w;
  return w;
}

/** happy-dom does no layout: 50px rows in a 100px box, so two rows fit. */
function layOut(w: VueWrapper) {
  w.findAll('li').forEach((row, index) => {
    Object.defineProperty(row.element, 'offsetTop', { value: index * LINE_HEIGHT });
    Object.defineProperty(row.element, 'offsetHeight', { value: LINE_HEIGHT });
  });
  Object.defineProperty(w.element, 'clientHeight', { value: BOX_HEIGHT });
  return w.element as HTMLElement;
}

const buttons = (w: VueWrapper) => w.findAll('[data-testid="transcript-line"]');
const currentFlags = (w: VueWrapper) => buttons(w).map((b) => b.attributes('aria-current'));

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

describe('TranscriptList lines', () => {
  it('shows each line with its time code', () => {
    const w = mountList(0);

    const text = buttons(w).map((b) => b.text().replace(/\s+/g, ' '));

    expect(text).toEqual(['0:02 Hello there.', '0:05 Welcome back.', '1:05 Goodbye now.']);
  });

  it('renders an empty list when there are no lines', () => {
    const w = mountList(3, []);

    expect(w.find('[data-testid="transcript-lines"]').exists()).toBe(true);
    expect(buttons(w)).toHaveLength(0);
  });

  it('asks to seek to the start of the clicked line', async () => {
    const w = mountList(0);

    await buttons(w)[2].trigger('click');

    expect(w.emitted('seek')).toEqual([[65]]);
  });

  it('marks no line before the first one starts', () => {
    const w = mountList(1);

    expect(currentFlags(w)).toEqual([undefined, undefined, undefined]);
    expect(w.find('[data-testid="transcript-now"]').exists()).toBe(false);
  });

  it('marks the spoken line with aria-current and a "Now" label', () => {
    const w = mountList(5);

    expect(currentFlags(w)).toEqual([undefined, 'true', undefined]);
    expect(w.findAll('[data-testid="transcript-now"]')).toHaveLength(1);
    expect(buttons(w)[1].text()).toContain('Now');
  });

  it('keeps a line current through the pause after it, then moves on', async () => {
    const w = mountList(4.5);
    expect(currentFlags(w)).toEqual(['true', undefined, undefined]);

    await w.setProps({ currentTime: 80 });

    expect(currentFlags(w)).toEqual([undefined, undefined, 'true']);
  });

  it('staggers the arrival of lines and stops adding delay after the ninth', () => {
    const w = mountList(0, manyLines(11));

    const delays = w.findAll('li').map((li) => (li.element as HTMLElement).style.animationDelay);

    expect(delays.slice(0, 3)).toEqual(['0ms', '40ms', '80ms']);
    expect(delays.slice(8)).toEqual(['320ms', '320ms', '320ms']);
  });
});

describe('TranscriptList follows playback', () => {
  it('scrolls down to a line below the visible part', async () => {
    const w = mountList(0, manyLines(6));
    const box = layOut(w);

    await w.setProps({ currentTime: 4 });

    expect(box.scrollTop).toBe(200);
  });

  it('scrolls up to a line above the visible part', async () => {
    const w = mountList(5, manyLines(6));
    const box = layOut(w);
    box.scrollTop = 200;

    await w.setProps({ currentTime: 1 });

    expect(box.scrollTop).toBe(50);
  });

  it('leaves the list still when the line is already visible', async () => {
    const w = mountList(0, manyLines(6));
    const box = layOut(w);
    box.scrollTop = 25;

    await w.setProps({ currentTime: 1 });

    expect(box.scrollTop).toBe(25);
  });

  it('leaves the list still when playback returns to before the first line', async () => {
    const w = mountList(5);
    const box = layOut(w);
    box.scrollTop = 30;

    await w.setProps({ currentTime: 0 });

    expect(box.scrollTop).toBe(30);
  });
});
