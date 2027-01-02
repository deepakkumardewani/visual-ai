<script lang="ts">
const RESIZE_MS = 260;
const EASE_OUT_EXPO = 'cubic-bezier(0.16, 1, 0.3, 1)';
</script>

<script setup lang="ts">
/**
 * The watermark exactly where and how large the tool stamps it. Lives inside a frame that is a size
 * container of the video's shape, so output pixels become container units and nothing is measured.
 */
import { computed, useTemplateRef, watch } from 'vue';

import { VIDEO_WATERMARK_PLACEMENT } from '@visual-ai/shared';

import { useReducedMotion } from '@/composables/useReducedMotion';
import type { VideoSize } from '@/composables/useStagePlayback';

const PERCENT = 100;
const CROP_CORNERS = [
  'tw-left-0 tw-top-0 tw-border-l-2 tw-border-t-2',
  'tw-right-0 tw-top-0 tw-border-r-2 tw-border-t-2',
  'tw-bottom-0 tw-left-0 tw-border-b-2 tw-border-l-2',
  'tw-bottom-0 tw-right-0 tw-border-b-2 tw-border-r-2',
] as const;

const props = defineProps<{
  text: string;
  /** Font size in output pixels. */
  size: number;
  video: VideoSize;
  /** Crop marks and the "Fixed by this tool" label. */
  cropMarks?: boolean;
}>();

const mark = useTemplateRef<HTMLElement>('mark');
const isReduced = useReducedMotion();

const share = (px: number, of: number) => (px / of) * PERCENT;
const placement = computed(() => ({
  right: `${share(VIDEO_WATERMARK_PLACEMENT.insetPx, props.video.width)}cqw`,
  bottom: `${share(VIDEO_WATERMARK_PLACEMENT.insetPx, props.video.height)}cqh`,
  fontSize: `${share(props.size, props.video.height)}cqh`,
}));
/** Sits on top of the mark, and stays inside the frame when the mark fills it. */
const labelBottom = computed(
  () =>
    `min(${share(VIDEO_WATERMARK_PLACEMENT.insetPx + props.size, props.video.height)}cqh + 0.75rem, 100cqh - 2rem)`,
);

// The text is set at its new size at once; the change is played back from the old one (M13).
watch(
  () => props.size,
  (size, previous) => {
    if (isReduced.value) return;
    mark.value?.animate([{ transform: `scale(${previous / size})` }, { transform: 'none' }], {
      duration: RESIZE_MS,
      easing: EASE_OUT_EXPO,
    });
  },
  { flush: 'post' },
);
</script>

<template>
  <div class="tw-pointer-events-none tw-absolute tw-inset-0">
    <div
      ref="mark"
      class="mark tw-absolute tw-origin-bottom-right tw-whitespace-nowrap"
      :style="placement"
      data-testid="video-watermark-mark"
    >
      <span :style="{ opacity: VIDEO_WATERMARK_PLACEMENT.opacity }">{{ text }}</span>
      <template v-if="cropMarks">
        <span
          v-for="corner in CROP_CORNERS"
          :key="corner"
          aria-hidden="true"
          class="crop tw-absolute tw-size-2.5 tw-border-0 tw-border-solid"
          :class="corner"
          data-testid="video-watermark-crop"
        />
      </template>
    </div>
    <span
      v-if="cropMarks"
      class="tw-absolute tw-right-2 tw-inline-flex tw-items-center tw-gap-1 tw-rounded-full tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-px-2.5 tw-py-0.5 tw-text-[0.6875rem] tw-font-semibold tw-text-[rgb(var(--tw-on-scrim))]"
      :style="{ bottom: labelBottom }"
      data-testid="video-watermark-fixed"
    >
      <svg
        viewBox="0 0 24 24"
        class="tw-size-3"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      Fixed by this tool
    </span>
  </div>
</template>

<style scoped>
/* Anton is the face the tool stamps with. */
.mark {
  color: rgb(var(--tw-on-scrim));
  font-family: Anton, Impact, sans-serif;
  line-height: 1;
}

.crop {
  border-color: rgb(var(--tw-on-scrim));
  margin: -0.25rem;
}
</style>
