import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';

const isLoaded = ref(true);
const isSignedIn = ref<boolean | undefined>(true);

vi.mock('vue-clerk', () => ({
  useUser: () => ({ isLoaded, isSignedIn }),
  useAuth: () => ({ getToken: vi.fn().mockResolvedValue('t') }),
}));

const fetchMock = vi.hoisted(() => ({ respond: vi.fn(), calls: 0 }));
vi.mock('@/composables/useFetch', () => ({
  useFetch: () => ({
    json: async () => {
      fetchMock.calls += 1;
      return fetchMock.respond();
    },
  }),
}));

import { FLAGS_FETCH_TIMEOUT_MS, useFlagsStore } from '@/stores/flags';

const ok = (flags: Record<string, boolean>) => ({
  data: ref({ flags }),
  error: ref(null),
});

let pinia: ReturnType<typeof createPinia>;

describe('useFlagsStore', () => {
  // Stop each test's store watchers so they cannot react to the shared Clerk refs later.
  afterEach(() => (pinia as unknown as { _e: { stop: () => void } })._e.stop());

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    isLoaded.value = true;
    isSignedIn.value = true;
    fetchMock.calls = 0;
    fetchMock.respond.mockReset();
  });

  it('reads every flag as off before anything loads', () => {
    const store = useFlagsStore();
    expect(store.isEnabled('song')).toBe(false);
    expect(store.isEnabled('sketch')).toBe(false);
  });

  it('exposes the server state once loaded', async () => {
    fetchMock.respond.mockReturnValue(ok({ song: true, video: false }));
    const store = useFlagsStore();
    await store.ensureLoaded();
    expect(store.isEnabled('song')).toBe(true);
    expect(store.isEnabled('video')).toBe(false);
    expect(store.isEnabled('music')).toBe(false);
  });

  it('fails closed when the request errors', async () => {
    fetchMock.respond.mockReturnValue({ data: ref(null), error: ref(new Error('500')) });
    const store = useFlagsStore();
    await store.ensureLoaded();
    expect(store.isEnabled('song')).toBe(false);
  });

  it('fails closed when the request throws', async () => {
    fetchMock.respond.mockRejectedValue(new Error('network'));
    const store = useFlagsStore();
    await expect(store.ensureLoaded()).resolves.toBeUndefined();
    expect(store.isEnabled('song')).toBe(false);
  });

  it('does not refetch on later ensureLoaded calls', async () => {
    fetchMock.respond.mockReturnValue(ok({ song: true }));
    const store = useFlagsStore();
    await store.ensureLoaded();
    await store.ensureLoaded();
    expect(fetchMock.calls).toBe(1);
  });

  it('waits for Clerk before the first fetch', async () => {
    isLoaded.value = false;
    fetchMock.respond.mockReturnValue(ok({ song: true }));
    const store = useFlagsStore();
    const loading = store.ensureLoaded();
    await nextTick();
    expect(fetchMock.calls).toBe(0);
    isLoaded.value = true;
    await loading;
    expect(fetchMock.calls).toBe(1);
    expect(store.isEnabled('song')).toBe(true);
  });

  it('makes a navigation racing the first load wait for it instead of seeing all-off (FF-GUARD)', async () => {
    isLoaded.value = false;
    fetchMock.respond.mockReturnValue(ok({ song: true }));
    const store = useFlagsStore();
    const settled: string[] = [];
    const first = store.ensureLoaded().then(() => settled.push('first'));
    const second = store.ensureLoaded().then(() => {
      settled.push('second');
      return store.isEnabled('song');
    });
    // Drain every pending microtask: a caller that skipped the shared load would settle here.
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(settled).toEqual([]);

    isLoaded.value = true;
    await first;
    expect(await second).toBe(true);
    expect(fetchMock.calls).toBe(1);
  });

  it('fails closed instead of hanging when the request never answers', async () => {
    vi.useFakeTimers();
    try {
      fetchMock.respond.mockReturnValue(new Promise(() => {}));
      const store = useFlagsStore();
      const loading = store.ensureLoaded();
      await vi.advanceTimersByTimeAsync(FLAGS_FETCH_TIMEOUT_MS);
      await loading;
      expect(store.isEnabled('song')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refetches when the signed-in state changes', async () => {
    fetchMock.respond.mockReturnValueOnce(ok({ song: false }));
    const store = useFlagsStore();
    await store.ensureLoaded();
    fetchMock.respond.mockReturnValueOnce(ok({ song: true }));
    isSignedIn.value = false;
    await store.ensureLoaded();
    expect(fetchMock.calls).toBe(2);
    expect(store.isEnabled('song')).toBe(true);
  });
});
