import { FEATURE_FLAG_KEYS, type FeatureFlagKey, type FlagsResponse } from '@visual-ai/shared';
import { defineStore } from 'pinia';
import { ref, watch } from 'vue';

import { useAuthStore } from '@/stores/auth';

import { useFetch } from '@/composables/useFetch';
import { ADMIN_GUARD_CLERK_TIMEOUT_MS } from '@/utils/feedbackUi';
import { createLogger } from '@/utils/logger';

const log = createLogger('flags');

// The request is authenticated through Clerk, which never answers if it cannot load (outage, bad
// key for the origin); without a bound every navigation would wait on it forever.
export const FLAGS_FETCH_TIMEOUT_MS = 5000;

type FlagState = Record<FeatureFlagKey, boolean>;

function allOff(): FlagState {
  return Object.fromEntries(FEATURE_FLAG_KEYS.map((key) => [key, false])) as FlagState;
}

/**
 * Feature-flag state for the signed-in session. Fails closed: until a fetch succeeds (and
 * whenever one fails) every flag reads as off, so a dark-launched surface never leaks.
 */
export const useFlagsStore = defineStore('flags', () => {
  const auth = useAuthStore();

  const flags = ref<FlagState>(allOff());
  const pending = ref<Promise<void> | null>(null);
  let requestedFor: string | null = null;
  let initialLoad: Promise<void> | null = null;

  function isEnabled(key: FeatureFlagKey): boolean {
    return flags.value[key] === true;
  }

  async function requestFlags(): Promise<FlagState | null> {
    try {
      const { data, error } = await useFetch('/flags').json<FlagsResponse>();
      if (error.value || !data.value?.flags) {
        log.warn('flags fetch failed; keeping every flag off', { error: error.value });
        return null;
      }
      return { ...allOff(), ...data.value.flags };
    } catch (error) {
      log.warn('flags fetch threw; keeping every flag off', { error });
      return null;
    }
  }

  /** Always resolves; a failed, hung or late request leaves every flag off. */
  async function fetchFlags(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        log.warn('flags fetch timed out; keeping every flag off');
        resolve(null);
      }, FLAGS_FETCH_TIMEOUT_MS);
    });
    const next = await Promise.race([requestFlags(), timedOut]);
    clearTimeout(timer);
    flags.value = next ?? allOff();
  }

  /** On a hard reload Clerk has no token yet, and the flags depend on who is signed in. */
  function waitForClerk(): Promise<void> {
    if (auth.isLoaded) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(done, ADMIN_GUARD_CLERK_TIMEOUT_MS);
      const stop = watch(
        () => auth.isLoaded,
        (loaded) => loaded && done(),
      );
      function done() {
        clearTimeout(timer);
        stop();
        resolve();
      }
    });
  }

  /** One fetch per auth state (a failed one is not retried until it changes): the sync watcher and the first load share a request. */
  function refresh(): Promise<void> {
    const sessionKey = `${auth.isLoaded}:${auth.isSignedIn}`;
    if (requestedFor === sessionKey) return pending.value ?? Promise.resolve();
    requestedFor = sessionKey;
    const request = fetchFlags().finally(() => {
      if (pending.value === request) pending.value = null;
    });
    pending.value = request;
    return request;
  }

  // flush sync so a sign-in/out is already refetching before the next navigation guard runs.
  watch(
    () => [auth.isLoaded, auth.isSignedIn],
    () => {
      if (initialLoad && auth.isLoaded) void refresh();
    },
    { flush: 'sync' },
  );

  /**
   * Resolves once flags for the current session are in; safe to call from every navigation.
   * Every caller shares the first load, so a navigation racing it never decides on all-OFF.
   */
  async function ensureLoaded(): Promise<void> {
    initialLoad ??= waitForClerk().then(refresh);
    await initialLoad;
    // A sign-in/out after the first load starts a refetch that the caller must also wait for.
    await pending.value;
  }

  return { flags, isEnabled, ensureLoaded, refresh };
});
