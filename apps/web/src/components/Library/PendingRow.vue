<script setup lang="ts">
/**
 * An audio job still running, shown in place of the row it will become: stage text, a real
 * progress bar (transform scaleX, never a shimmer) and the stage steps. Once the finished asset
 * arrives it cross-fades into that TrackRow, which then plays its own arrival (M11-M13).
 */
import { useIntervalFn } from '@vueuse/core';
import { computed, ref, watch } from 'vue';

import type { MediaAssetDto, MediaJobStage } from '@visual-ai/shared';

import { STAGE_COPY } from '@/composables/useMediaJob';

import type { CoverKind } from '@/utils/coverArt';

import CoverArt from '@/components/Audio/CoverArt.vue';
import TimeCode from '@/components/Audio/TimeCode.vue';

import TrackRow from './TrackRow.vue';

const TICK_MS = 1000;
const MS_PER_SECOND = 1000;
const STAGE_ORDER: readonly MediaJobStage[] = ['queued', 'composing', 'mastering', 'saving'];
/** Speech is read in one pass, so a server "mastering" report is still the reading step. */
const SPEECH_STAGE_ORDER: readonly MediaJobStage[] = ['queued', 'composing', 'saving'];
const SPEECH_STAGE_COPY: Record<MediaJobStage, string> = {
  ...STAGE_COPY,
  composing: 'Reading',
  mastering: 'Reading',
};
/** Bar fill per stage when the server reports no fraction: never empty, never full before done. */
const STAGE_PROGRESS: Record<MediaJobStage, number> = {
  queued: 0.08,
  composing: 0.4,
  mastering: 0.75,
  saving: 0.92,
};

const props = withDefaults(
  defineProps<{
    /** Job id; seeds the placeholder sleeve until the asset (and its own seed) exists. */
    jobId: string;
    stage: MediaJobStage;
    /** Server-reported elapsed time; the clock keeps counting between reports. */
    elapsedMs: number;
    kind: CoverKind;
    prompt?: string;
    /** Server progress, 0-1, when the provider reports one. */
    progress?: number;
    /** The finished asset: the row cross-fades into its TrackRow. */
    asset?: MediaAssetDto | null;
    queue?: readonly MediaAssetDto[];
    compact?: boolean;
  }>(),
  {
    prompt: '',
    progress: undefined,
    asset: null,
    queue: () => [],
    compact: false,
  },
);

const emit = defineEmits<{
  favorite: [asset: MediaAssetDto, next: boolean];
  more: [asset: MediaAssetDto, anchor: HTMLElement];
  open: [asset: MediaAssetDto, opener: HTMLElement];
}>();

const reportedAt = ref(Date.now());
const now = ref(reportedAt.value);
watch(
  () => props.elapsedMs,
  () => {
    reportedAt.value = Date.now();
    now.value = reportedAt.value;
  },
);
const { pause: stopClock } = useIntervalFn(() => {
  now.value = Date.now();
}, TICK_MS);
watch(
  () => props.asset,
  (asset) => {
    if (asset) stopClock();
  },
);

const elapsedSec = computed(() => (props.elapsedMs + now.value - reportedAt.value) / MS_PER_SECOND);
const isSpeech = computed(() => props.kind === 'speech');
const steps = computed(() => (isSpeech.value ? SPEECH_STAGE_ORDER : STAGE_ORDER));
const stageCopy = computed(() => (isSpeech.value ? SPEECH_STAGE_COPY : STAGE_COPY));
const stageIndex = computed(() =>
  steps.value.indexOf(isSpeech.value && props.stage === 'mastering' ? 'composing' : props.stage),
);
const fill = computed(() => {
  const reported = props.progress;
  if (reported === undefined || Number.isNaN(reported)) return STAGE_PROGRESS[props.stage];
  return Math.min(1, Math.max(STAGE_PROGRESS.queued, reported));
});
const placeholderTrack = computed(() => ({
  id: props.jobId,
  prompt: props.prompt,
}));

function stepState(index: number): 'done' | 'now' | 'next' {
  if (index < stageIndex.value) return 'done';
  return index === stageIndex.value ? 'now' : 'next';
}
</script>

<template>
  <li class="tw-list-none" data-testid="pending-row" :data-job-id="jobId">
    <Transition
      mode="out-in"
      enter-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <TrackRow
        v-if="asset"
        :asset="asset"
        :queue="queue"
        :compact="compact"
        tag="div"
        @favorite="(...args) => emit('favorite', ...args)"
        @more="(...args) => emit('more', ...args)"
        @open="(...args) => emit('open', ...args)"
      />
      <div
        v-else
        class="pending-row-enter tw-grid tw-grid-cols-[3.25rem_minmax(0,1fr)] tw-items-center tw-gap-3.5 tw-rounded-[0.875rem] tw-bg-canvas tw-px-2 tw-py-3 tw-ring-1 tw-ring-inset tw-ring-hairline md:tw-grid-cols-[3.25rem_minmax(0,1fr)_auto]"
      >
        <span
          class="tw-relative tw-grid tw-size-[3.25rem] tw-place-items-center tw-overflow-hidden tw-rounded-[0.625rem] tw-bg-surface-2 tw-text-accent"
          aria-hidden="true"
        >
          <span class="tw-absolute tw-inset-0 tw-grid tw-place-items-center tw-opacity-35">
            <CoverArt :track="placeholderTrack" :kind="kind" size="player" />
          </span>
          <svg
            viewBox="0 0 24 24"
            class="tw-relative tw-size-5"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
          >
            <path d="M3.5 12h2M7.5 8v8M11.5 5v14M15.5 9v6M19.5 11v2" />
          </svg>
        </span>

        <div class="tw-min-w-0">
          <p class="tw-m-0 tw-flex tw-items-baseline tw-gap-2">
            <!-- Only the stage is announced; the clock would read out every second. -->
            <span
              role="status"
              data-testid="pending-row-stage"
              class="tw-text-[0.9375rem] tw-font-semibold tw-text-ink-primary"
              >{{ stageCopy[stage] }}</span
            >
            <span class="tw-text-[0.8125rem] tw-text-ink-muted" aria-hidden="true">
              <TimeCode :seconds="elapsedSec" />
            </span>
          </p>
          <div
            class="tw-mt-2 tw-h-1 tw-overflow-hidden tw-rounded-full tw-bg-surface-2"
            aria-hidden="true"
          >
            <span
              data-testid="pending-row-bar"
              class="tw-block tw-h-full tw-origin-left tw-bg-accent tw-transition-transform tw-duration-[380ms] tw-ease-studio-out-expo motion-reduce:tw-transition-none"
              :style="{ transform: `scaleX(${fill})` }"
            />
          </div>
          <p
            class="tw-m-0 tw-mt-2 tw-flex tw-flex-wrap tw-gap-x-3.5 tw-gap-y-1 tw-text-[0.78125rem]"
            aria-hidden="true"
          >
            <span
              v-for="(step, index) in steps"
              :key="step"
              class="tw-inline-flex tw-items-center tw-gap-1.5"
              :class="{
                'tw-text-ink-muted': stepState(index) === 'done',
                'tw-font-semibold tw-text-ink-primary': stepState(index) === 'now',
                'tw-text-ink-faint': stepState(index) === 'next',
              }"
            >
              <svg
                v-if="stepState(index) === 'done'"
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
              <span
                v-else-if="stepState(index) === 'now'"
                class="tw-size-1.5 tw-rounded-full tw-bg-accent"
              />
              {{ stageCopy[step] }}
            </span>
          </p>
        </div>

        <p
          v-if="!compact"
          class="tw-m-0 tw-hidden tw-text-right tw-text-[0.78125rem] tw-leading-snug tw-text-ink-muted md:tw-block"
        >
          You can leave this page.<br />We'll keep your {{ isSpeech ? 'audio' : 'track' }}.
        </p>
      </div>
    </Transition>
  </li>
</template>

<style scoped>
/* Pending job row arrives (studio-frame M9); reduced motion keeps the fade only, at 150ms. */
.pending-row-enter {
  --pending-enter-duration: 380ms;
  --pending-reduced-duration: 150ms;
  animation: pending-row-rise var(--pending-enter-duration) var(--tw-ease-out-expo) both;
}

@keyframes pending-row-rise {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}

@keyframes pending-row-fade {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pending-row-enter {
    animation: pending-row-fade var(--pending-reduced-duration) linear both;
  }
}
</style>
