import type { MediaAssetDto } from '@visual-ai/shared';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useUnsavedResultsStore } from '@/stores/unsavedResults';
import { useUserStore } from '@/stores/user';

const TOOL = 'watermark_image';
const assetOf = (name: string, saved = false) =>
  ({
    id: name,
    type: 'image',
    url: `https://files.example/${name}.png`,
    title: name,
    saved,
  }) as MediaAssetDto;

const KEY_1 = 'visual-ai:unsaved-results:user-1';
const idsOf = () =>
  useUnsavedResultsStore()
    .listFor(TOOL)
    .map(({ asset }) => asset.id);

/** A reload starts with fresh stores; the user id arrives once sign-in has loaded. */
function signInAfterReload(userId: string) {
  setActivePinia(createPinia());
  useUnsavedResultsStore();
  useUserStore().userId = userId;
}

describe('unsavedResults store', () => {
  beforeEach(() => {
    sessionStorage.clear();
    signInAfterReload('user-1');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('keeps every unsaved result, newest first', () => {
    const store = useUnsavedResultsStore();
    store.keep(TOOL, assetOf('first'));
    store.keep(TOOL, assetOf('second'));
    expect(store.listFor(TOOL).map(({ asset }) => asset.id)).toEqual(['second', 'first']);
  });

  it('ignores a saved result and does not list the same file twice', () => {
    const store = useUnsavedResultsStore();
    store.keep(TOOL, assetOf('stored', true));
    store.keep(TOOL, assetOf('first'));
    store.keep(TOOL, assetOf('first'));
    expect(store.listFor(TOOL)).toHaveLength(1);
  });

  it('discards only the given file', () => {
    const store = useUnsavedResultsStore();
    store.keep(TOOL, assetOf('first'));
    store.keep(TOOL, assetOf('second'));
    store.discard(assetOf('second'));
    expect(store.listFor(TOOL).map(({ asset }) => asset.id)).toEqual(['first']);
  });

  it('shows results to the tool and the user that made them only', () => {
    const store = useUnsavedResultsStore();
    store.keep(TOOL, assetOf('first'));
    expect(store.listFor('autocaption')).toEqual([]);
    useUserStore().userId = 'user-2';
    expect(store.listFor(TOOL)).toEqual([]);
  });

  it('brings results back after a reload, with the time they were made', () => {
    vi.useFakeTimers({ now: 1_000 });
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    vi.setSystemTime(2_000);
    useUnsavedResultsStore().keep(TOOL, assetOf('second'));
    signInAfterReload('user-1');
    expect(idsOf()).toEqual(['second', 'first']);
    expect(
      useUnsavedResultsStore()
        .listFor(TOOL)
        .map(({ madeAt }) => madeAt),
    ).toEqual([2_000, 1_000]);
  });

  it('forgets a discarded result for good', () => {
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    useUnsavedResultsStore().discard(assetOf('first'));
    signInAfterReload('user-1');
    expect(idsOf()).toEqual([]);
    expect(sessionStorage.getItem(KEY_1)).toBeNull();
  });

  it('never shows one user the results of another, and gives them back to their owner', () => {
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    signInAfterReload('user-2');
    expect(idsOf()).toEqual([]);
    useUnsavedResultsStore().keep(TOOL, assetOf('second'));
    signInAfterReload('user-1');
    expect(idsOf()).toEqual(['first']);
  });

  it('restores only entries that are whole, unsaved, on the web and this user’s', () => {
    const entry = { tool: TOOL, userId: 'user-1', madeAt: 1, asset: assetOf('good') };
    const bad = [
      null,
      { ...entry, userId: 'user-2' },
      { ...entry, madeAt: 'yesterday' },
      { ...entry, madeAt: -1e300 },
      { ...entry, madeAt: 1e300 },
      { ...entry, madeAt: Date.now() + 60_000 },
      { ...entry, asset: { ...assetOf('no-url'), url: 'not a url' } },
      { ...entry, asset: undefined },
      { ...entry, asset: assetOf('stored', true) },
      { ...entry, asset: { ...assetOf('script'), url: 'javascript:alert(1)' } },
      { ...entry, asset: { ...assetOf('untitled'), title: 7 } },
    ];
    sessionStorage.setItem(KEY_1, JSON.stringify([...bad, entry]));
    signInAfterReload('user-1');
    expect(idsOf()).toEqual(['good']);
  });

  it('brings results back in a browser without URL.canParse', () => {
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override canParse = undefined as never;
      },
    );
    signInAfterReload('user-1');
    expect(idsOf()).toEqual(['first']);
    useUnsavedResultsStore().keep(TOOL, assetOf('second'));
    signInAfterReload('user-1');
    expect(idsOf()).toEqual(['second', 'first']);
  });

  it('loads a user’s own results even when another user’s list holds an entry of theirs', () => {
    const entryOf = (name: string) => ({
      tool: TOOL,
      userId: 'user-2',
      madeAt: 1,
      asset: assetOf(name),
    });
    sessionStorage.setItem(KEY_1, JSON.stringify([entryOf('misplaced')]));
    sessionStorage.setItem('visual-ai:unsaved-results:user-2', JSON.stringify([entryOf('own')]));
    signInAfterReload('user-1');
    useUserStore().userId = 'user-2';
    expect(idsOf()).toEqual(['own']);
  });

  it.each(['{not json', '{"a":1}'])('starts empty when storage holds %s', (raw) => {
    sessionStorage.setItem(KEY_1, raw);
    signInAfterReload('user-1');
    expect(idsOf()).toEqual([]);
  });

  it('keeps working in memory when storage is full or blocked', () => {
    const refuse = () => {
      throw new DOMException('refused', 'QuotaExceededError');
    };
    vi.stubGlobal('sessionStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    signInAfterReload('user-1');
    useUnsavedResultsStore().keep(TOOL, assetOf('first'));
    expect(idsOf()).toEqual(['first']);
    useUnsavedResultsStore().discard(assetOf('first'));
    expect(idsOf()).toEqual([]);
  });
});
