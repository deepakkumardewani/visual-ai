<script setup lang="ts">
/** Three bars that follow the loaded track's peaks at the playhead; render only while it plays. */
import { computed } from 'vue';

import { useMotion } from '@/composables/useDashboardMotion';

import { usePlayerStore } from '@/stores/player';

import { cachedPeaks, placeholderPeaks } from '@/utils/peaks';

/** Bars sample the peaks a few buckets apart so they move independently. */
const BAR_OFFSETS = [0, 3, 6] as const;
/** Static bars for reduced motion. */
const REST_LEVELS = [0.5, 1, 0.7] as const;
const MIN_LEVEL = 0.35;

const props = defineProps<{ url: string; seed: string }>();

const player = usePlayerStore();
const { allowTransforms } = useMotion();

const progress = computed(() => (player.duration ? player.currentTime / player.duration : 0));

/** Decoded peaks when they carry signal; silence or no decode yet falls back to the seeded shape. */
function currentPeaks(): readonly number[] {
  const decoded = cachedPeaks(props.url);
  if (decoded?.some((peak) => peak > 0)) return decoded;
  return placeholderPeaks(props.seed);
}

const levels = computed<readonly number[]>(() => {
  if (!allowTransforms.value) return REST_LEVELS;
  // Read before the peaks: the peak cache is not reactive, the playhead is what re-runs this.
  const position = progress.value;
  const peaks = currentPeaks();
  const at = Math.floor(position * (peaks.length - 1));
  return BAR_OFFSETS.map((offset) =>
    Math.max(MIN_LEVEL, Math.min(1, peaks[(at + offset) % peaks.length] ?? 0)),
  );
});
</script>

<template>
  <span class="tw-inline-flex tw-h-3 tw-items-end tw-gap-0.5" aria-hidden="true">
    <span
      v-for="(level, index) in levels"
      :key="index"
      class="tw-block tw-h-full tw-w-0.5 tw-origin-bottom tw-rounded-full tw-bg-current tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      :style="{ transform: `scaleY(${level})` }"
    />
  </span>
</template>
