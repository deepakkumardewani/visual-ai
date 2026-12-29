import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import WatermarkFilmstrip from '@/components/Tools/WatermarkFilmstrip.vue';

const SRC = 'https://cdn.test/clip.mp4';
/** Middles of five equal slices of a 10s clip. */
const FRAME_TIMES = [1, 3, 5, 7, 9];

const BASE_PROPS = {
  src: SRC,
  video: { width: 1080, height: 1920 },
  durationSec: 10,
  caption: 'Same spot and size on every frame.',
};

let wrapper: VueWrapper | undefined;
let samplers: HTMLVideoElement[] = [];
const drawImage = vi.fn();

async function mountStrip(props: Record<string, unknown> = {}) {
  wrapper = mount(WatermarkFilmstrip, { props: { ...BASE_PROPS, ...props } });
  await flushPromises();
  return wrapper;
}

async function emit(video: HTMLVideoElement, event: 'loadeddata' | 'seeked' | 'error') {
  video.dispatchEvent(new Event(event));
  await flushPromises();
}

const frames = (w: VueWrapper) => w.findAll('[data-testid="watermark-filmstrip-frame"]');
const revealed = (w: VueWrapper) =>
  w.findAll('canvas').filter((canvas) => canvas.classes('tw-opacity-100')).length;
const strip = (w: VueWrapper) => w.find('[data-testid="watermark-filmstrip"]');

beforeEach(() => {
  samplers = [];
  drawImage.mockReset();
  const createElement = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string, options?: object) => {
    const element = createElement(tag, options);
    if (tag === 'video') samplers.push(element as HTMLVideoElement);
    return element;
  }) as typeof document.createElement);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  vi.restoreAllMocks();
});

describe('WatermarkFilmstrip frames', () => {
  it('offers five frames with the caption before any is read', async () => {
    const w = await mountStrip();

    expect(frames(w).map((frame) => frame.attributes('aria-label'))).toEqual([
      'Go to 0:01',
      'Go to 0:03',
      'Go to 0:05',
      'Go to 0:07',
      'Go to 0:09',
    ]);
    expect(w.text()).toContain('Same spot and size on every frame.');
    expect(revealed(w)).toBe(0);
  });

  it('samples one muted hidden video from the source', async () => {
    await mountStrip();

    expect(samplers).toHaveLength(1);
    expect(samplers[0].getAttribute('src')).toBe(SRC);
    expect(samplers[0].muted).toBe(true);
    expect(samplers[0].preload).toBe('auto');
  });

  it('seeks through the five moments and reveals each frame as it is drawn', async () => {
    const w = await mountStrip();
    const [video] = samplers;
    await emit(video, 'loadeddata');

    const seeks: number[] = [];
    const counts: number[] = [];
    for (const _ of FRAME_TIMES) {
      seeks.push(video.currentTime);
      await emit(video, 'seeked');
      counts.push(revealed(w));
    }

    expect(seeks).toEqual(FRAME_TIMES);
    expect(counts).toEqual([1, 2, 3, 4, 5]);
    expect(drawImage).toHaveBeenCalledTimes(5);
    // 360px wide, keeping the 1080x1920 shape.
    expect(drawImage).toHaveBeenLastCalledWith(video, 0, 0, 360, 640);
  });

  it('still finishes when the browser offers no drawing context', async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    const w = await mountStrip();
    const [video] = samplers;

    await emit(video, 'loadeddata');
    await emit(video, 'seeked');

    expect(revealed(w)).toBe(1);
    expect(strip(w).exists()).toBe(true);
  });

  it('waits for a duration before reading anything', async () => {
    const w = await mountStrip({ durationSec: 0 });
    expect(samplers).toHaveLength(0);

    await w.setProps({ durationSec: 10 });
    await flushPromises();

    expect(samplers).toHaveLength(1);
  });

  it('asks to seek to the clicked frame', async () => {
    const w = await mountStrip();

    await frames(w)[2].trigger('click');

    expect(w.emitted('seek')).toEqual([[5]]);
  });

  it('cannot be used to seek while disabled', async () => {
    const w = await mountStrip({ disabled: true });

    await frames(w)[2].trigger('click');

    expect(frames(w).every((frame) => frame.attributes('disabled') === '')).toBe(true);
    expect(w.emitted('seek')).toBeUndefined();
  });
});

describe('WatermarkFilmstrip mark', () => {
  it('stamps the watermark on every frame of the source', async () => {
    const w = await mountStrip({ mark: { text: '@handle', size: 40 } });

    const marks = w.findAll('[data-testid="video-watermark-mark"]');
    expect(marks.map((mark) => mark.text())).toEqual(Array(5).fill('@handle'));
  });

  it.each([
    ['a finished file', undefined],
    ['blank text', { text: '   ', size: 40 }],
  ])('adds no mark for %s', async (_case, mark) => {
    const w = await mountStrip({ mark });

    expect(frames(w)).toHaveLength(5);
    expect(w.find('[data-testid="video-watermark-mark"]').exists()).toBe(false);
  });
});

describe('WatermarkFilmstrip failures and replacement', () => {
  it('hides the strip when the video cannot be read', async () => {
    const w = await mountStrip();

    await emit(samplers[0], 'error');

    expect(strip(w).exists()).toBe(false);
  });

  it('tries again when a new video arrives after a failure', async () => {
    const w = await mountStrip();
    await emit(samplers[0], 'error');

    await w.setProps({ src: 'https://cdn.test/other.mp4' });
    await flushPromises();
    await emit(samplers[1], 'loadeddata');
    await emit(samplers[1], 'seeked');

    expect(strip(w).exists()).toBe(true);
    expect(revealed(w)).toBe(1);
  });

  it('starts over on a new source and ignores late events from the old one', async () => {
    const w = await mountStrip();
    const [first] = samplers;
    await emit(first, 'loadeddata');
    await emit(first, 'seeked');

    await w.setProps({ src: 'https://cdn.test/other.mp4' });
    await flushPromises();
    await emit(first, 'seeked');

    expect(first.getAttribute('src')).toBeNull();
    expect(samplers[1].getAttribute('src')).toBe('https://cdn.test/other.mp4');
    expect(revealed(w)).toBe(0);
    expect(drawImage).toHaveBeenCalledTimes(1);
  });

  it('releases the video and stops drawing once removed', async () => {
    const w = await mountStrip();
    const [video] = samplers;
    await emit(video, 'loadeddata');

    w.unmount();
    wrapper = undefined;
    await emit(video, 'seeked');

    expect(video.getAttribute('src')).toBeNull();
    expect(drawImage).not.toHaveBeenCalled();
  });
});
