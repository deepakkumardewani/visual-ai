<script setup lang="ts">
/**
 * One video on a tool's stage, at its own shape. Only the picture and what is drawn on it live
 * here; the transport sits below the frame so it never covers a mark or a caption (R94).
 */
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

import type { StagePlayback } from '@/composables/useStagePlayback';

const DEFAULT_RATIO = 16 / 9;
/** Safari only paints a first frame when it is asked for one. */
const FIRST_FRAME = '#t=0.1';

/** A source video, a preview of captions, a finished file. */
const CHIP_ICONS = {
  video: 'M3.5 5h17v14h-17zM8 5v14M16 5v14M3.5 9.7H8M3.5 14.3H8M16 9.7h4.5M16 14.3h4.5',
  captions: 'M3.5 5h17v14h-17zM10.5 10.4a2 2 0 1 0 0 3.2M16.5 10.4a2 2 0 1 0 0 3.2',
  done: 'M5 12.5l4.5 4.5L19 7.5',
} as const;

const props = withDefaults(
  defineProps<{
    src: string;
    /** What the video is, for screen readers. */
    label: string;
    playback: StagePlayback;
    /** Room kept beside the frame for the `aside` slot. */
    asideWidth?: string;
    /** The button in the corner: remove the source, or leave a result. */
    actionLabel: string;
    actionTestId: string;
    chipIcon: keyof typeof CHIP_ICONS;
    /** Shows the label as text instead of a cross. */
    hasActionText?: boolean;
  }>(),
  { asideWidth: '0rem', hasActionText: false },
);

defineEmits<{ action: [] }>();

defineSlots<{
  /** Top left of the stage: what is being shown. */
  chip?: () => unknown;
  /** Drawn on the picture; the frame is a size container, so 100cqh is the video's height. */
  overlay?: () => unknown;
  /** Beside the picture, at its height. */
  aside?: () => unknown;
}>();

const video = useTemplateRef<HTMLVideoElement>('video');
const ratio = computed(() => {
  const size = props.playback.size.value;
  return size ? size.width / size.height : DEFAULT_RATIO;
});

onMounted(() => video.value && props.playback.attach(video.value));
onBeforeUnmount(() => video.value && props.playback.detach(video.value));
</script>

<template>
  <div class="room tw-relative tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center">
    <div
      class="frame tw-relative tw-shrink-0 tw-overflow-hidden"
      :style="{ '--ratio': ratio, '--aside': asideWidth }"
      data-testid="tool-video-frame"
    >
      <video
        ref="video"
        :src="`${src}${FIRST_FRAME}`"
        :aria-label="label"
        class="tw-block tw-h-full tw-w-full tw-object-contain"
        preload="auto"
        playsinline
        data-testid="tool-video"
        @click="playback.toggle()"
      />
      <slot v-if="playback.isReady.value" name="overlay" />
    </div>
    <div
      v-if="$slots.aside && playback.isReady.value"
      class="aside tw-shrink-0"
      :style="{ '--ratio': ratio, '--aside': asideWidth }"
    >
      <slot name="aside" />
    </div>

    <p
      v-if="playback.hasFailed.value"
      class="tw-absolute tw-inset-x-6 tw-top-1/2 tw-m-0 -tw-translate-y-1/2 tw-text-center tw-text-sm tw-text-ink-muted"
      role="status"
      data-testid="tool-video-unplayable"
    >
      This browser can’t play the video here. The tool can still use it.
    </p>

    <div
      v-if="$slots.chip"
      class="tw-pointer-events-none tw-absolute tw-left-3 tw-top-3 tw-inline-flex tw-max-w-[calc(100%-5rem)] tw-items-center tw-gap-1.5 tw-rounded-full tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-px-3 tw-py-1 tw-text-xs tw-font-semibold tw-text-[rgb(var(--tw-on-scrim))]"
    >
      <svg
        viewBox="0 0 24 24"
        class="tw-size-3.5 tw-shrink-0"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path :d="CHIP_ICONS[chipIcon]" />
      </svg>
      <slot name="chip" />
    </div>
    <button
      type="button"
      :data-testid="actionTestId"
      :aria-label="hasActionText ? undefined : actionLabel"
      :title="hasActionText ? undefined : actionLabel"
      class="tw-absolute tw-right-2 tw-top-2 tw-inline-flex tw-h-11 tw-min-w-11 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-text-[0.8125rem] tw-font-semibold tw-text-[rgb(var(--tw-on-scrim))] tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-bg-[rgb(var(--tw-scrim)/0.75)] active:tw-scale-[0.93] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
      :class="hasActionText ? 'tw-px-4' : 'tw-p-0'"
      @click="$emit('action')"
    >
      <template v-if="hasActionText">{{ actionLabel }}</template>
      <svg
        v-else
        viewBox="0 0 24 24"
        class="tw-size-4"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
/* The page swaps source and result inside <Transition name="stage-swap"> (M2, M8). */
.room.stage-swap-enter-active,
.room.stage-swap-leave-active {
  transition:
    opacity var(--tw-duration-slow) var(--tw-ease-out-expo),
    transform var(--tw-duration-slow) var(--tw-ease-out-expo);
}

.room.stage-swap-enter-from {
  opacity: 0;
  transform: scale(0.9);
}

.room.stage-swap-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .room.stage-swap-enter-active,
  .room.stage-swap-leave-active {
    transition: opacity 150ms var(--tw-ease-out-expo);
  }

  .room.stage-swap-enter-from {
    transform: none;
  }
}

.room {
  container-type: size;
}

/* The largest box of the video's own shape that fits, so its corners are the video's corners. */
.frame,
.aside {
  --frame-width: min(100cqw - var(--aside), 100cqh * var(--ratio));
}

.frame {
  width: var(--frame-width);
  aspect-ratio: var(--ratio);
  container-type: size;
}

.aside {
  width: var(--aside);
  height: calc(var(--frame-width) / var(--ratio));
}
</style>
