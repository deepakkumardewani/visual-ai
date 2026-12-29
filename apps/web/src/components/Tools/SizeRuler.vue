<script lang="ts">
/** Round steps, so the ticks are easy to count at any resolution. */
const TICK_STEPS = [20, 50, 100, 200, 500, 1000];
const MAX_TICKS = 12;
</script>

<script setup lang="ts">
/** The frame's height in output pixels, with the mark's own height on it at true scale. */
import { computed } from 'vue';

import { VIDEO_WATERMARK_PLACEMENT } from '@visual-ai/shared';

const PERCENT = 100;

const props = defineProps<{
  /** Font size in output pixels. */
  size: number;
  /** Output height in pixels. */
  height: number;
}>();

const share = (px: number) => `${(px / props.height) * PERCENT}%`;

const ticks = computed(() => {
  const step =
    TICK_STEPS.find((candidate) => props.height / candidate <= MAX_TICKS) ?? TICK_STEPS.at(-1)!;
  return Array.from({ length: Math.floor(props.height / step) + 1 }, (_, index) => index * step);
});
const label = computed(
  () => `The text is ${props.size} pixels tall on a video ${props.height} pixels tall`,
);
</script>

<template>
  <div
    role="img"
    :aria-label="label"
    class="tw-relative tw-h-full tw-text-[0.6875rem] tw-tabular-nums tw-text-ink-muted"
    data-testid="size-ruler"
  >
    <div class="tw-absolute tw-inset-y-0 tw-left-2 tw-w-3 tw-overflow-hidden">
      <span
        v-for="tick in ticks"
        :key="tick"
        class="tw-absolute tw-left-0 tw-h-px tw-w-1.5 tw-bg-ink-faint"
        :style="{ bottom: share(tick) }"
      />
      <span
        class="tw-absolute tw-left-0 tw-min-h-0.5 tw-w-full tw-rounded-sm tw-bg-accent"
        :style="{ bottom: share(VIDEO_WATERMARK_PLACEMENT.insetPx), height: share(size) }"
        data-testid="size-ruler-mark"
      />
    </div>
    <!-- Below 1024px the stage button sits here; the filmstrip caption gives the height. -->
    <span class="tw-absolute tw-left-6 tw-top-0 max-lg:tw-hidden">{{ height }}</span>
    <span
      class="tw-absolute tw-left-6 tw-font-semibold tw-text-ink-primary"
      :style="{ bottom: `min(${share(size / 2)}, 100% - 2.25rem)` }"
      >{{ size }} px</span
    >
  </div>
</template>
