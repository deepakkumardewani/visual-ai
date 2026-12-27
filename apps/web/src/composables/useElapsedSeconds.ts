import { useIntervalFn } from '@vueuse/core';
import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue';

const TICK_MS = 1000;
const MS_PER_SECOND = 1000;

/** Seconds a job has run: the server's last report, counted on locally until the next one. */
export function useElapsedSeconds(reportedMs: MaybeRefOrGetter<number>) {
  const reportedAt = ref(Date.now());
  const now = ref(reportedAt.value);

  watch(
    () => toValue(reportedMs),
    () => {
      reportedAt.value = Date.now();
      now.value = reportedAt.value;
    },
  );
  useIntervalFn(() => {
    now.value = Date.now();
  }, TICK_MS);

  return computed(() => (toValue(reportedMs) + now.value - reportedAt.value) / MS_PER_SECOND);
}
