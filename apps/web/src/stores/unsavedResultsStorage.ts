import type { MediaAssetDto } from '@visual-ai/shared';

import { createLogger } from '@/utils/logger';

const log = createLogger('unsaved-results');

/** One key per user, so nobody's results are ever read for somebody else. */
const STORAGE_PREFIX = 'visual-ai:unsaved-results:';
const ASSET_TYPES: readonly unknown[] = ['image', 'video', 'audio'];
const WEB_PROTOCOLS: readonly string[] = ['https:', 'http:'];

export interface UnsavedEntry {
  tool: string;
  userId: string;
  asset: MediaAssetDto;
  /** When the result reached this tab, in epoch ms: the server sends no time for an unsaved one. */
  madeAt: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

// Not `URL.canParse`: the oldest browsers we build for do not have it.
function isWebUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    return WEB_PROTOCOLS.includes(new URL(value).protocol);
  } catch {
    return false; // The constructor throws on text that is not a URL: that is the answer here.
  }
}

/** A number `Date` cannot hold would throw when formatted; a future one would never expire. */
function isPastTime(value: unknown): boolean {
  return (
    typeof value === 'number' && !Number.isNaN(new Date(value).getTime()) && value <= Date.now()
  );
}

function isUnsavedAsset(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    (value.prompt === undefined || typeof value.prompt === 'string') &&
    ASSET_TYPES.includes(value.type) &&
    value.saved === false &&
    isWebUrl(value.url)
  );
}

function isEntryOf(userId: string, value: unknown): value is UnsavedEntry {
  return (
    isRecord(value) &&
    value.userId === userId &&
    typeof value.tool === 'string' &&
    isPastTime(value.madeAt) &&
    isUnsavedAsset(value.asset)
  );
}

// Storage can be full, blocked or edited by hand; the results stay in memory either way.
export function loadUnsavedEntries(userId: string): UnsavedEntry[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + userId);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value) => isEntryOf(userId, value));
  } catch (error) {
    log.warn('Could not read the unsaved results', { error });
    return [];
  }
}

export function saveUnsavedEntries(userId: string, entries: UnsavedEntry[]): void {
  try {
    if (entries.length) {
      sessionStorage.setItem(STORAGE_PREFIX + userId, JSON.stringify(entries));
    } else {
      sessionStorage.removeItem(STORAGE_PREFIX + userId);
    }
  } catch (error) {
    log.warn('Could not remember the unsaved results', { error });
  }
}
