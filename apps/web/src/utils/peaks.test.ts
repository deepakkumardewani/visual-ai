import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cachedPeaks,
  computePeaks,
  loadPeaks,
  placeholderPeaks,
  resetPeaksState,
  ROW_PEAK_BUCKETS,
} from '@/utils/peaks';

const KEY_PREFIX = 'visual-ai:peaks:v1:';

/** In-memory Storage whose setItem can be made to throw (happy-dom's Storage cannot be spied). */
function stubStorage(
  entries: Record<string, string>,
  failWrite: (key: string, size: number) => boolean,
) {
  const map = new Map(Object.entries(entries));
  const storage = {
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    setItem: (key: string, value: string) => {
      if (failWrite(key, map.size)) throw new Error('QuotaExceededError');
      map.set(key, value);
    },
  };
  vi.stubGlobal('localStorage', storage);
  return storage;
}

function audioBuffer(samples: number[]): AudioBuffer {
  return { getChannelData: () => Float32Array.from(samples) } as unknown as AudioBuffer;
}

function stubDecoding(samples = [0.5, 1]) {
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData() {
        return Promise.resolve(audioBuffer(samples));
      }
    },
  );
}

function okResponse() {
  return { ok: true, status: 200, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) };
}

describe('peaks utils', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetPeaksState();
    localStorage.clear();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('placeholderPeaks', () => {
    it('is deterministic for the same seed', () => {
      expect(placeholderPeaks('song-1')).toEqual(placeholderPeaks('song-1'));
    });

    it('differs between seeds', () => {
      expect(placeholderPeaks('song-1')).not.toEqual(placeholderPeaks('song-2'));
    });

    it('defaults to the row bucket count and stays inside 0.15..0.85', () => {
      const peaks = placeholderPeaks('range');
      expect(peaks).toHaveLength(ROW_PEAK_BUCKETS);
      expect(ROW_PEAK_BUCKETS).toBe(96);
      expect(Math.min(...peaks)).toBeGreaterThanOrEqual(0.15);
      expect(Math.max(...peaks)).toBeLessThanOrEqual(0.85);
    });

    it('honours a custom bucket count', () => {
      expect(placeholderPeaks('x', 10)).toHaveLength(10);
    });
  });

  describe('computePeaks', () => {
    it('buckets the first channel by absolute max and quantises to 0.01', () => {
      expect(computePeaks(audioBuffer([0.5, -1, 0, 0.256]), 2)).toEqual([1, 0.26]);
    });
  });

  describe('cachedPeaks', () => {
    it('returns null when nothing is stored', () => {
      expect(cachedPeaks('a.mp3')).toBeNull();
    });

    it('reads from localStorage and then serves from memory', () => {
      localStorage.setItem(`${KEY_PREFIX}a.mp3`, JSON.stringify({ at: 1, peaks: [0.1, 0.2] }));
      expect(cachedPeaks('a.mp3')).toEqual([0.1, 0.2]);
      localStorage.clear();
      expect(cachedPeaks('a.mp3')).toEqual([0.1, 0.2]);
    });

    it('treats an empty stored peaks array as a miss', () => {
      localStorage.setItem(`${KEY_PREFIX}a.mp3`, JSON.stringify({ at: 1, peaks: [] }));
      expect(cachedPeaks('a.mp3')).toBeNull();
    });

    it('treats a non-array peaks value as a miss', () => {
      localStorage.setItem(`${KEY_PREFIX}a.mp3`, JSON.stringify({ at: 1, peaks: 'nope' }));
      expect(cachedPeaks('a.mp3')).toBeNull();
    });

    it('returns null and warns on corrupt JSON', () => {
      localStorage.setItem(`${KEY_PREFIX}a.mp3`, '{not json');
      expect(cachedPeaks('a.mp3')).toBeNull();
      expect(warn).toHaveBeenCalledWith('[peaks] cache read failed', 'a.mp3', expect.any(Error));
    });
  });

  describe('loadPeaks', () => {
    it('decodes, caches in memory and localStorage, and fetches once', async () => {
      stubDecoding([0.5, 1]);
      const fetchMock = vi.fn().mockResolvedValue(okResponse());
      vi.stubGlobal('fetch', fetchMock);

      await expect(loadPeaks('a.mp3', 's')).resolves.toEqual([0.5, 1]);
      await expect(loadPeaks('a.mp3', 's')).resolves.toEqual([0.5, 1]);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith('a.mp3', { mode: 'cors', credentials: 'omit' });
      const stored = JSON.parse(localStorage.getItem(`${KEY_PREFIX}a.mp3`) ?? 'null');
      expect(stored.peaks).toEqual([0.5, 1]);
      expect(cachedPeaks('a.mp3')).toEqual([0.5, 1]);
    });

    it('returns stored peaks without fetching', async () => {
      localStorage.setItem(`${KEY_PREFIX}b.mp3`, JSON.stringify({ at: 1, peaks: [0.3] }));
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await expect(loadPeaks('b.mp3', 's')).resolves.toEqual([0.3]);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('shares one decode between concurrent callers of the same url', async () => {
      stubDecoding();
      const fetchMock = vi.fn().mockResolvedValue(okResponse());
      vi.stubGlobal('fetch', fetchMock);

      const [first, second] = await Promise.all([loadPeaks('c.mp3', 's'), loadPeaks('c.mp3', 's')]);

      expect(first).toEqual([0.5, 1]);
      expect(second).toEqual([0.5, 1]);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('falls back to the placeholder on an HTTP error and does not retry', async () => {
      stubDecoding();
      const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 });
      vi.stubGlobal('fetch', fetchMock);

      await expect(loadPeaks('d.mp3', 'seed')).resolves.toEqual(placeholderPeaks('seed'));
      expect(warn).toHaveBeenCalledWith(
        '[peaks] decode failed, using placeholder',
        'd.mp3',
        expect.objectContaining({ message: 'peaks fetch 404' }),
      );
      await expect(loadPeaks('d.mp3', 'seed')).resolves.toEqual(placeholderPeaks('seed'));
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(cachedPeaks('d.mp3')).toBeNull();
    });

    it('falls back to the placeholder when decoding rejects', async () => {
      vi.stubGlobal(
        'OfflineAudioContext',
        class {
          decodeAudioData() {
            return Promise.reject(new Error('bad audio'));
          }
        },
      );
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse()));
      await expect(loadPeaks('e.mp3', 'seed')).resolves.toEqual(placeholderPeaks('seed'));
    });

    it('allows only two decodes at a time and starts the next as one finishes', async () => {
      stubDecoding();
      const resolvers: Array<(value: unknown) => void> = [];
      const fetchMock = vi.fn(() => new Promise((resolve) => resolvers.push(resolve)));
      vi.stubGlobal('fetch', fetchMock);

      const all = ['1.mp3', '2.mp3', '3.mp3'].map((url) => loadPeaks(url, 's'));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(fetchMock).not.toHaveBeenCalledWith('3.mp3', expect.anything());

      resolvers[0](okResponse());
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
      expect(fetchMock).toHaveBeenLastCalledWith('3.mp3', expect.anything());

      resolvers[1](okResponse());
      resolvers[2](okResponse());
      await expect(Promise.all(all)).resolves.toEqual([
        [0.5, 1],
        [0.5, 1],
        [0.5, 1],
      ]);
    });

    it('evicts the oldest cached entries when storage is full, keeping other keys', async () => {
      stubDecoding();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse()));
      const storage = stubStorage(
        {
          unrelated: 'keep',
          [`${KEY_PREFIX}old`]: JSON.stringify({ at: 100, peaks: [0.1] }),
          [`${KEY_PREFIX}newer`]: JSON.stringify({ at: 200, peaks: [0.2] }),
          [`${KEY_PREFIX}undated`]: JSON.stringify({ peaks: [0.3] }),
        },
        (key, size) => key === `${KEY_PREFIX}f.mp3` && size > 2,
      );

      await expect(loadPeaks('f.mp3', 's')).resolves.toEqual([0.5, 1]);

      expect(storage.getItem(`${KEY_PREFIX}undated`)).toBeNull();
      expect(storage.getItem(`${KEY_PREFIX}old`)).toBeNull();
      expect(storage.getItem(`${KEY_PREFIX}newer`)).not.toBeNull();
      expect(storage.getItem('unrelated')).toBe('keep');
      expect(JSON.parse(storage.getItem(`${KEY_PREFIX}f.mp3`) ?? 'null').peaks).toEqual([0.5, 1]);
    });

    it('skips persisting with a warning when storage is full and nothing can be evicted', async () => {
      stubDecoding();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse()));
      stubStorage({}, () => true);

      await expect(loadPeaks('g.mp3', 's')).resolves.toEqual([0.5, 1]);

      expect(warn).toHaveBeenCalledWith(
        '[peaks] cache write skipped, storage full',
        expect.any(Error),
      );
      expect(cachedPeaks('g.mp3')).toEqual([0.5, 1]);
    });

    it('stops with a warning when eviction hits a corrupt cache entry', async () => {
      stubDecoding();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(okResponse()));
      stubStorage({ [`${KEY_PREFIX}broken`]: '{oops' }, () => true);

      await expect(loadPeaks('h.mp3', 's')).resolves.toEqual([0.5, 1]);

      expect(warn).toHaveBeenCalledWith('[peaks] cache eviction failed', expect.any(SyntaxError));
      expect(warn).toHaveBeenCalledWith(
        '[peaks] cache write skipped, storage full',
        expect.any(Error),
      );
    });
  });

  describe('resetPeaksState', () => {
    it('clears the in-memory cache and failure memory', async () => {
      stubDecoding();
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({ ok: false, status: 500 })
        .mockResolvedValue(okResponse());
      vi.stubGlobal('fetch', fetchMock);

      await loadPeaks('i.mp3', 's');
      resetPeaksState();
      await expect(loadPeaks('i.mp3', 's')).resolves.toEqual([0.5, 1]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });
});
