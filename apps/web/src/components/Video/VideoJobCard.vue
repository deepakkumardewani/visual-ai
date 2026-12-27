<script setup lang="ts">
/** A running render, shown on the stage over the dimmed poster (M5, M6). */
import { computed } from 'vue';

import type { MediaJobStage } from '@visual-ai/shared';

import TimeCode from '@/components/Audio/TimeCode.vue';

import { useElapsedSeconds } from '@/composables/useElapsedSeconds';

interface RenderStep {
  stage: MediaJobStage;
  label: string;
  heading: string;
  /** Bar fill: the server reports a stage, not a fraction, so it is never empty or full. */
  fill: number;
}

const STEPS: readonly RenderStep[] = [
  { stage: 'queued', label: 'Queued', heading: 'Waiting for a slot', fill: 0.08 },
  { stage: 'composing', label: 'Rendering', heading: 'Rendering your shot', fill: 0.4 },
  { stage: 'mastering', label: 'Encoding', heading: 'Encoding your shot', fill: 0.75 },
  { stage: 'saving', label: 'Saving', heading: 'Saving your shot', fill: 0.92 },
];

const props = defineProps<{
  stage: MediaJobStage;
  /** Server-reported elapsed time; the clock keeps counting between reports. */
  elapsedMs: number;
}>();

const elapsedSec = useElapsedSeconds(() => props.elapsedMs);
const currentIndex = computed(() => STEPS.findIndex(({ stage }) => stage === props.stage));
const current = computed(() => STEPS[currentIndex.value] ?? STEPS[0]);
</script>

<template>
  <section
    data-testid="job-progress"
    class="job-card tw-w-full tw-max-w-[26.25rem] tw-rounded-2xl tw-bg-canvas tw-p-5 tw-ring-1 tw-ring-inset tw-ring-hairline"
  >
    <p class="tw-m-0 tw-flex tw-items-baseline tw-gap-2">
      <!-- Only the stage is announced; the clock would read out every second. -->
      <span
        role="status"
        data-testid="job-progress-stage"
        class="tw-text-[0.9375rem] tw-font-semibold tw-text-ink-primary"
        >{{ current.heading }}</span
      >
      <span class="tw-text-[0.8125rem] tw-text-ink-muted" aria-hidden="true">
        <TimeCode :seconds="elapsedSec" />
      </span>
    </p>
    <div
      class="tw-mt-2.5 tw-h-1 tw-overflow-hidden tw-rounded-full tw-bg-surface-2"
      aria-hidden="true"
    >
      <span
        data-testid="job-progress-bar"
        class="tw-block tw-h-full tw-origin-left tw-bg-accent tw-transition-transform tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-none"
        :style="{ transform: `scaleX(${current.fill})` }"
      />
    </div>
    <p
      class="job-steps tw-m-0 tw-mt-2.5 tw-flex tw-flex-wrap tw-gap-x-3.5 tw-gap-y-1 tw-text-[0.78125rem]"
      aria-hidden="true"
    >
      <span
        v-for="(step, index) in STEPS"
        :key="step.stage"
        class="tw-inline-flex tw-items-center tw-gap-1.5"
        :class="{
          'tw-text-ink-muted': index < currentIndex,
          'tw-font-semibold tw-text-ink-primary': index === currentIndex,
          'tw-text-ink-faint': index > currentIndex,
        }"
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
        {{ step.label }}
      </span>
    </p>
    <p class="tw-m-0 tw-mt-3 tw-text-[0.78125rem] tw-leading-normal tw-text-ink-muted">
      Usually under two minutes. You can leave this page; we’ll keep your video.
    </p>
  </section>
</template>

<style scoped>
/* On the smallest stage the steps would push the card past its box; the heading names the step. */
@container (max-width: 21rem) {
  .job-steps {
    display: none;
  }
}

.job-card {
  animation: job-card-rise var(--tw-duration-slow) var(--tw-ease-out-expo) both;
}

@keyframes job-card-rise {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}

@keyframes job-card-fade {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .job-card {
    animation: job-card-fade 150ms linear both;
  }
}
</style>
