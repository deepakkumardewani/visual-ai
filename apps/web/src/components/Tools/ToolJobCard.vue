<script setup lang="ts">
/** A running tool job, shown on the stage over the dimmed photo (M6, M7). */
import { computed } from 'vue';

import type { MediaJobStage } from '@visual-ai/shared';

import TimeCode from '@/components/Audio/TimeCode.vue';

import { useElapsedSeconds } from '@/composables/useElapsedSeconds';

const props = defineProps<{
  stage: MediaJobStage;
  /** Server-reported elapsed time; the clock keeps counting between reports. */
  elapsedMs: number;
  /** What the tool is doing, e.g. "Placing your watermark". */
  heading: string;
  /** Name of the working step, e.g. "Stamping". */
  workLabel: string;
}>();

/** Bar fill per step: the server reports a stage, not a fraction, so it is never empty or full. */
const STEP_FILL = [0.12, 0.58, 0.9];
const STEP_INDEX: Record<MediaJobStage, number> = {
  queued: 0,
  composing: 1,
  mastering: 1,
  saving: 2,
};

const elapsedSec = useElapsedSeconds(() => props.elapsedMs);
const steps = computed(() => ['Queued', props.workLabel, 'Saving']);
const currentIndex = computed(() => STEP_INDEX[props.stage]);
</script>

<template>
  <section
    data-testid="job-progress"
    class="tw-w-full tw-max-w-[26.25rem] tw-rounded-card-lg tw-bg-canvas tw-px-5 tw-py-4 tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline"
  >
    <p class="tw-m-0 tw-flex tw-items-baseline tw-justify-between tw-gap-2">
      <!-- Only the step is announced; the clock would read out every second. -->
      <span class="tw-text-[0.9375rem] tw-font-semibold tw-text-ink-primary">{{ heading }}</span>
      <span role="status" class="tw-sr-only" data-testid="job-progress-stage"
        >{{ heading }}: {{ steps[currentIndex] }}</span
      >
      <span class="tw-text-[0.8125rem] tw-text-ink-muted" aria-hidden="true">
        <TimeCode :seconds="elapsedSec" />
      </span>
    </p>
    <div
      class="tw-mt-2.5 tw-h-1 tw-overflow-hidden tw-rounded-full tw-bg-surface-3"
      aria-hidden="true"
    >
      <span
        data-testid="job-progress-bar"
        class="tw-block tw-h-full tw-origin-left tw-bg-accent tw-transition-transform tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-none"
        :style="{ transform: `scaleX(${STEP_FILL[currentIndex]})` }"
      />
    </div>
    <p
      class="tw-m-0 tw-mt-2.5 tw-flex tw-flex-wrap tw-gap-x-3.5 tw-gap-y-1 tw-text-[0.78125rem]"
      aria-hidden="true"
    >
      <span
        v-for="(step, index) in steps"
        :key="step"
        class="tw-inline-flex tw-items-center tw-gap-1.5"
        :class="
          index === currentIndex ? 'tw-font-semibold tw-text-ink-primary' : 'tw-text-ink-muted'
        "
      >
        <svg
          v-if="index < currentIndex"
          viewBox="0 0 24 24"
          class="tw-size-[0.8125rem]"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        <span v-else-if="index === currentIndex" class="tw-size-1.5 tw-rounded-full tw-bg-accent" />
        {{ step }}
      </span>
    </p>
  </section>
</template>
