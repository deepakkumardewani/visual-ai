import { effectScope, nextTick, ref, type EffectScope, type Ref } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePeaks } from '@/composables/usePeaks';
import { placeholderPeaks, resetPeaksState } from '@/utils/peaks';

const KEY_PREFIX = 'visual-ai:peaks:v1:';

class FakeObserver {
  static instances: FakeObserver[] = [];
  observed: Element[] = [];
  disconnect = vi.fn();
  constructor(private callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
    FakeObserver.instances.push(this);
  }
  observe(element: Element) {
    this.observed.push(element);
  }
  emit(...flags: boolean[]) {
    this.callback(flags.map((isIntersecting) => ({ isIntersecting })));
  }
}

function stubDecoding(samples = [0.5, 1]) {
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData() {
        return Promise.resolve({ getChannelData: () => Float32Array.from(samples) });
      }
    },
  );
}

function okResponse() {
  return { ok: true, status: 200, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) };
}

describe('usePeaks', () => {
  let scope: EffectScope;

  function setup(
    url: Ref<string | null | undefined>,
    seed: Ref<string> = ref('seed'),
    element: HTMLElement | null = document.createElement('div'),
  ) {
    const target = ref<HTMLElement | null>(element);
    const result = scope.run(() => usePeaks(url, seed, target))!;
    return { ...result, target, seed };
  }

  beforeEach(() => {
    resetPeaksState();
    localStorage.clear();
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    scope = effectScope();
  });

  afterEach(() => {
    scope.stop();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts with the seeded placeholder when there is no url', async () => {
    const { peaks, isPlaceholder } = setup(ref(null), ref('abc'));
    await nextTick();
    expect(peaks.value).toEqual(placeholderPeaks('abc'));
    expect(isPlaceholder.value).toBe(true);
  });

  it('starts with cached real peaks and is not a placeholder', () => {
    localStorage.setItem(`${KEY_PREFIX}a.mp3`, JSON.stringify({ at: 1, peaks: [0.4, 0.6] }));
    const { peaks, isPlaceholder } = setup(ref('a.mp3'));
    expect(peaks.value).toEqual([0.4, 0.6]);
    expect(isPlaceholder.value).toBe(false);
  });

  it('does not decode until the element is in view, then swaps in real peaks', async () => {
    stubDecoding([0.5, 1]);
    const fetchMock = vi.fn().mockResolvedValue(okResponse());
    vi.stubGlobal('fetch', fetchMock);
    const element = document.createElement('div');
    const { peaks, isPlaceholder } = setup(ref('b.mp3'), ref('seed'), element);
    await nextTick();

    expect(FakeObserver.instances).toHaveLength(1);
    expect(FakeObserver.instances[0].observed).toEqual([element]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(peaks.value).toEqual(placeholderPeaks('seed'));

    FakeObserver.instances[0].emit(true);

    await vi.waitFor(() => expect(peaks.value).toEqual([0.5, 1]));
    expect(isPlaceholder.value).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('ignores entries that are not intersecting', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    setup(ref('c.mp3'));
    await nextTick();
    FakeObserver.instances[0].emit(false, false);
    await nextTick();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('treats any intersecting entry as in view', async () => {
    stubDecoding();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse()));
    const { peaks } = setup(ref('d.mp3'));
    await nextTick();
    FakeObserver.instances[0].emit(false, true);
    await vi.waitFor(() => expect(peaks.value).toEqual([0.5, 1]));
  });

  it('keeps the placeholder and flags it when decoding fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    const fetchSpy = vi.mocked(globalThis.fetch);
    const { peaks, isPlaceholder } = setup(ref('e.mp3'), ref('seed-e'));
    await nextTick();
    FakeObserver.instances[0].emit(true);
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await nextTick();
    expect(peaks.value).toEqual(placeholderPeaks('seed-e'));
    expect(isPlaceholder.value).toBe(true);
  });

  it('does nothing in view when the url is empty', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { peaks } = setup(ref(undefined), ref('seed-f'));
    await nextTick();
    FakeObserver.instances[0].emit(true);
    await nextTick();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(peaks.value).toEqual(placeholderPeaks('seed-f'));
  });

  it('drops a stale decode result when the url changed meanwhile', async () => {
    stubDecoding([0.9]);
    let release: (value: unknown) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise((resolve) => (release = resolve))),
    );
    localStorage.setItem(`${KEY_PREFIX}new.mp3`, JSON.stringify({ at: 1, peaks: [0.2, 0.3] }));
    const url = ref<string | null>('old.mp3');
    const { peaks } = setup(url);
    await nextTick();
    FakeObserver.instances[0].emit(true);
    await vi.waitFor(() => expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1));

    url.value = 'new.mp3';
    await vi.waitFor(() => expect(peaks.value).toEqual([0.2, 0.3]));
    release(okResponse());
    await vi.waitFor(() => expect(localStorage.getItem(`${KEY_PREFIX}old.mp3`)).not.toBeNull());
    await nextTick();

    expect(peaks.value).toEqual([0.2, 0.3]);
  });

  it('resets to the initial peaks when the row leaves view', async () => {
    stubDecoding([0.5, 1]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse()));
    const { peaks } = setup(ref('g.mp3'), ref('seed-g'));
    await nextTick();
    FakeObserver.instances[0].emit(true);
    await vi.waitFor(() => expect(peaks.value).toEqual([0.5, 1]));

    FakeObserver.instances[0].emit(false);
    await nextTick();

    // Real peaks are cached by now, so the reset keeps them rather than the placeholder.
    expect(peaks.value).toEqual([0.5, 1]);
  });

  it('reseeds the placeholder when the seed changes out of view', async () => {
    const seed = ref('one');
    const { peaks } = setup(ref(null), seed);
    await nextTick();
    expect(peaks.value).toEqual(placeholderPeaks('one'));
    seed.value = 'two';
    await nextTick();
    expect(peaks.value).toEqual(placeholderPeaks('two'));
  });

  it('does not observe without a target element', async () => {
    setup(ref('h.mp3'), ref('s'), null);
    await nextTick();
    expect(FakeObserver.instances).toHaveLength(0);
  });

  it('stays on the placeholder when IntersectionObserver is unavailable', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { peaks } = setup(ref('i.mp3'), ref('seed-i'));
    await nextTick();
    expect(peaks.value).toEqual(placeholderPeaks('seed-i'));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('disconnects the previous observer when the target changes and on scope dispose', async () => {
    const { target } = setup(ref('j.mp3'));
    await nextTick();
    const first = FakeObserver.instances[0];

    target.value = document.createElement('section');
    await nextTick();
    expect(first.disconnect).toHaveBeenCalledTimes(1);
    expect(FakeObserver.instances).toHaveLength(2);

    scope.stop();
    expect(FakeObserver.instances[1].disconnect).toHaveBeenCalledTimes(1);
  });
});
