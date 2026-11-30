import type { AdminFlagDto } from '@visual-ai/shared';
import { storeToRefs } from 'pinia';
import { ref } from 'vue';

import { useAppStore } from '@/stores/app';
import { fetchAdminFlags, updateAdminFlag } from '@/utils/adminFlagsApi';
import { RATE_LIMITED_STATUS } from '@/utils/feedbackUi';

export type AdminFlagsLoadState = 'loading' | 'ready' | 'error' | 'rate-limited';

const NOT_FOUND_STATUS = 404;
const TOGGLE_ERROR_COPY: Record<number, string> = {
  [RATE_LIMITED_STATUS]: 'Too many requests. Wait a few minutes, then try again.',
  [NOT_FOUND_STATUS]: 'That flag is no longer in the registry. Reload the list.',
};

function toggleErrorCopy(label: string, status: number): string {
  return TOGGLE_ERROR_COPY[status] ?? `Could not update “${label}”. It was put back.`;
}

/**
 * Toggles are optimistic: the row flips at once, then the PATCH response (fresh updatedAt/By)
 * replaces it, or the previous value is restored on failure. One request per key at a time.
 */
export function useAdminFlags() {
  const { snackbar, snackbarText } = storeToRefs(useAppStore());

  const flags = ref<AdminFlagDto[]>([]);
  const state = ref<AdminFlagsLoadState>('loading');
  const pendingKeys = ref<ReadonlySet<string>>(new Set());
  /** The toast fades in seconds; the row keeps the reason until its next toggle or a reload. */
  const rowErrors = ref<Record<string, string>>({});
  /** Set once any toggle lands; flag state is read at app start, so the page asks for a reload. */
  const changedSinceLoad = ref(false);

  async function load() {
    state.value = 'loading';
    const result = await fetchAdminFlags();
    if (!result.ok) {
      state.value = result.status === RATE_LIMITED_STATUS ? 'rate-limited' : 'error';
      return;
    }
    flags.value = result.data;
    rowErrors.value = {};
    changedSinceLoad.value = false;
    state.value = 'ready';
  }

  function replaceFlag(key: string, patch: Partial<AdminFlagDto>) {
    flags.value = flags.value.map((flag) => (flag.key === key ? { ...flag, ...patch } : flag));
  }

  function setPending(key: string, pending: boolean) {
    const next = new Set(pendingKeys.value);
    if (pending) next.add(key);
    else next.delete(key);
    pendingKeys.value = next;
  }

  function setRowError(key: string, message: string) {
    const { [key]: _cleared, ...rest } = rowErrors.value;
    rowErrors.value = message ? { ...rest, [key]: message } : rest;
  }

  function notify(message: string) {
    snackbarText.value = message;
    snackbar.value = true;
  }

  async function toggle(key: string) {
    const current = flags.value.find((flag) => flag.key === key);
    if (!current || current.stale || pendingKeys.value.has(key)) return;

    const previous = current.enabled;
    replaceFlag(key, { enabled: !previous });
    setRowError(key, '');
    setPending(key, true);
    const result = await updateAdminFlag(key, !previous);
    setPending(key, false);

    if (!result.ok) {
      replaceFlag(key, { enabled: previous });
      const message = toggleErrorCopy(current.label, result.status);
      setRowError(key, message);
      notify(message);
      return;
    }
    replaceFlag(key, result.data);
    changedSinceLoad.value = true;
  }

  return {
    flags,
    state,
    pendingKeys,
    rowErrors,
    changedSinceLoad,
    load,
    toggle,
  };
}
