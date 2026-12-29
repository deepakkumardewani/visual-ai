<script setup lang="ts">
/** Play, scrub and fullscreen for the video on the stage. Sits below the frame, never on it. */
import { computed } from 'vue';

import type { StagePlayback } from '@/composables/useStagePlayback';

import { formatTimeCode, formatTimeCodeOf } from '@/utils/timeCode';

const SEEK_STEP_SEC = 0.1;

const props = defineProps<{ playback: StagePlayback; disabled?: boolean }>();

const { currentTime, duration, isPlaying, isReady } = props.playback;
const isOff = computed(() => props.disabled || !isReady.value);
const share = computed(() =>
  duration.value ? Math.min(1, currentTime.value / duration.value) : 0,
);

function onScrub(event: Event) {
  props.playback.seek(Number((event.target as HTMLInputElement).value));
}
</script>

<template>
  <div
    class="tw-flex tw-items-center tw-gap-3 tw-text-xs tw-tabular-nums tw-text-ink-muted"
    data-testid="stage-transport"
  >
    <button
      type="button"
      :aria-label="isPlaying ? 'Pause' : 'Play'"
      :disabled="isOff"
      data-testid="stage-play"
      class="tw-grid tw-size-11 tw-shrink-0 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-ink-primary tw-p-0 tw-text-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:enabled:tw-scale-105 active:enabled:tw-scale-[0.93] disabled:tw-opacity-40 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:enabled:tw-scale-100 motion-reduce:active:enabled:tw-scale-100"
      @click="playback.toggle()"
    >
      <svg viewBox="0 0 24 24" class="tw-size-4" fill="currentColor" aria-hidden="true">
        <path v-if="isPlaying" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
        <path v-else d="M8 5.2v13.6L19 12z" />
      </svg>
    </button>
    <span data-testid="stage-time">{{ formatTimeCode(currentTime) }}</span>
    <div
      class="tw-group/scrub tw-relative tw-h-11 tw-min-w-0 tw-flex-1"
      :class="isOff && 'tw-opacity-40'"
    >
      <input
        type="range"
        min="0"
        :max="duration || 1"
        :step="SEEK_STEP_SEC"
        :value="currentTime"
        :disabled="isOff"
        aria-label="Position in the video"
        :aria-valuetext="formatTimeCodeOf(currentTime, duration)"
        data-testid="stage-scrubber"
        class="tw-peer tw-absolute tw-inset-0 tw-z-10 tw-m-0 tw-h-full tw-w-full tw-cursor-pointer tw-opacity-0 disabled:tw-cursor-not-allowed"
        @input="onScrub"
      />
      <span
        aria-hidden="true"
        class="tw-absolute tw-inset-x-0 tw-top-1/2 tw-h-1 -tw-translate-y-1/2 tw-overflow-hidden tw-rounded-full tw-bg-surface-3"
      >
        <span
          class="tw-block tw-h-full tw-origin-left tw-bg-accent"
          :style="{ transform: `scaleX(${share})` }"
        />
      </span>
      <span
        aria-hidden="true"
        class="tw-absolute tw-top-1/2 -tw-mt-2 tw-size-4 tw-rounded-full tw-border-2 tw-border-solid tw-border-accent tw-bg-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo peer-enabled:group-hover/scrub:tw-scale-[1.12] peer-enabled:group-active/scrub:tw-scale-[1.22] peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:tw-outline-offset-2 peer-focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:peer-enabled:group-hover/scrub:tw-scale-100 motion-reduce:peer-enabled:group-active/scrub:tw-scale-100"
        :style="{ left: `calc(${share} * (100% - 1rem))` }"
      />
    </div>
    <span>{{ formatTimeCode(duration) }}</span>
    <button
      type="button"
      aria-label="Full screen"
      title="Full screen"
      :disabled="isOff"
      data-testid="stage-fullscreen"
      class="tw-grid tw-size-11 tw-shrink-0 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:enabled:tw-bg-surface-2 active:enabled:tw-scale-[0.93] disabled:tw-opacity-40 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:enabled:tw-scale-100"
      @click="playback.enterFullscreen()"
    >
      <svg
        viewBox="0 0 24 24"
        class="tw-size-4"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
      </svg>
    </button>
  </div>
</template>
