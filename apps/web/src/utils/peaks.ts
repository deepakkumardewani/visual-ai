/**
 * Row-level waveform peaks: client-side decode with Web Audio, an in-memory plus localStorage
 * cache, a 2-wide decode queue, and a deterministic placeholder (same seed, same pattern) used
 * while computing or when decoding fails (CORS, 404). Nothing here throws to the UI.
 */
import { computePeaks as bucketPeaks, quantizePeaks } from './audioEditMath';
import { createRandom, hashSeed } from './coverArt';

export const ROW_PEAK_BUCKETS = 96;
const MAX_CONCURRENT_DECODES = 2;
const STORAGE_PREFIX = 'visual-ai:peaks:v1:';
const DECODE_SAMPLE_RATE = 44100;
const PLACEHOLDER_MIN = 0.15;
const PLACEHOLDER_SPAN = 0.7;
const PLACEHOLDER_SMOOTHING = 0.5;

interface StoredPeaks {
  at: number;
  peaks: number[];
}

const memory = new Map<string, number[]>();
const inflight = new Map<string, Promise<number[]>>();
const failed = new Set<string>();
const waiting: Array<() => void> = [];
let activeDecodes = 0;

/** Deterministic, smoothed pseudo-waveform so a row looks stable before real peaks arrive. */
export function placeholderPeaks(seed: string, buckets = ROW_PEAK_BUCKETS): number[] {
  const random = createRandom(hashSeed(`peaks\n${seed}`));
  let previous = 0.5;
  return Array.from({ length: buckets }, () => {
    previous = previous * PLACEHOLDER_SMOOTHING + random() * (1 - PLACEHOLDER_SMOOTHING);
    return Math.round((PLACEHOLDER_MIN + previous * PLACEHOLDER_SPAN) * 100) / 100;
  });
}

/** Buckets a decoded buffer's first channel and quantises it. */
export function computePeaks(buffer: AudioBuffer, buckets = ROW_PEAK_BUCKETS): number[] {
  return quantizePeaks(bucketPeaks(buffer.getChannelData(0), buckets));
}

function readStored(url: string): number[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + url);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPeaks;
    return Array.isArray(parsed.peaks) && parsed.peaks.length > 0 ? parsed.peaks : null;
  } catch (error) {
    console.warn('[peaks] cache read failed', url, error);
    return null;
  }
}

function evictOldest(): boolean {
  try {
    let oldestKey: string | null = null;
    let oldestAt = Infinity;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key?.startsWith(STORAGE_PREFIX)) continue;
      const at = (JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<StoredPeaks>).at ?? 0;
      if (at < oldestAt) {
        oldestAt = at;
        oldestKey = key;
      }
    }
    if (!oldestKey) return false;
    localStorage.removeItem(oldestKey);
    return true;
  } catch (error) {
    console.warn('[peaks] cache eviction failed', error);
    return false;
  }
}

/** Persists peaks; on quota errors drops the oldest entries until it fits or none remain. */
function writeStored(url: string, peaks: number[]): void {
  const payload = JSON.stringify({ at: Date.now(), peaks } satisfies StoredPeaks);
  for (;;) {
    try {
      localStorage.setItem(STORAGE_PREFIX + url, payload);
      return;
    } catch (error) {
      if (!evictOldest()) {
        console.warn('[peaks] cache write skipped, storage full', error);
        return;
      }
    }
  }
}

function acquireSlot(): Promise<void> {
  if (activeDecodes < MAX_CONCURRENT_DECODES) {
    activeDecodes += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => waiting.push(resolve));
}

function releaseSlot(): void {
  const next = waiting.shift();
  if (next) next();
  else activeDecodes -= 1;
}

async function decodeUrl(url: string): Promise<number[]> {
  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) throw new Error(`peaks fetch ${response.status}`);
  const context = new OfflineAudioContext(1, 1, DECODE_SAMPLE_RATE);
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  return computePeaks(buffer);
}

async function decodeQueued(url: string): Promise<number[]> {
  await acquireSlot();
  try {
    return await decodeUrl(url);
  } finally {
    releaseSlot();
  }
}

/** Cached real peaks for a url, or null (memory first, then localStorage). */
export function cachedPeaks(url: string): number[] | null {
  const hit = memory.get(url) ?? readStored(url);
  if (hit) memory.set(url, hit);
  return hit;
}

/** Real peaks for a url, or the seeded placeholder when decoding fails. Never rejects. */
export function loadPeaks(url: string, seed: string): Promise<number[]> {
  const cached = cachedPeaks(url);
  if (cached) return Promise.resolve(cached);
  if (failed.has(url)) return Promise.resolve(placeholderPeaks(seed));
  const pending =
    inflight.get(url) ??
    decodeQueued(url)
      .then((peaks) => {
        memory.set(url, peaks);
        writeStored(url, peaks);
        return peaks;
      })
      .catch((error) => {
        console.warn('[peaks] decode failed, using placeholder', url, error);
        failed.add(url);
        return placeholderPeaks(seed);
      })
      .finally(() => inflight.delete(url));
  inflight.set(url, pending);
  return pending;
}

/** Test hook: clears module state between specs. */
export function resetPeaksState(): void {
  memory.clear();
  inflight.clear();
  failed.clear();
  waiting.length = 0;
  activeDecodes = 0;
}
