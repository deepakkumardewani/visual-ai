<script lang="ts">
const FRAME_COUNT = 5;
/** Wide enough for a sharp tile on a dense screen. */
const SAMPLE_WIDTH_PX = 360;
</script>

<script setup lang="ts">
/**
 * Five moments of the video, sampled in the browser. Over the source each one carries the mark
 * where the tool will stamp it; over a result the mark is already in the picture.
 */
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';

import type { VideoSize } from '@/composables/useStagePlayback';

import { createLogger } from '@/utils/logger';
import { formatTimeCode } from '@/utils/timeCode';

import VideoMark from './VideoMark.vue';

const log = createLogger('watermarkFilmstrip');

const props = defineProps<{
  src: string;
  video: VideoSize;
  durationSec: number;
  /** Omitted for a finished file. */
  mark?: { text: string; size: number };
  caption: string;
  disabled?: boolean;
}>();

defineEmits<{ seek: [seconds: number] }>();

const canvases = useTemplateRef<HTMLCanvasElement[]>('canvases');
const drawnCount = ref(0);
const hasFailed = ref(false);
const times = computed(() =>
  Array.from(
    { length: FRAME_COUNT },
    (_, index) => ((index + 0.5) / FRAME_COUNT) * props.durationSec,
  ),
);
let sampler: AbortController | undefined;

function once(video: HTMLVideoElement, event: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    video.addEventListener(event, () => resolve(), { once: true, signal });
    video.addEventListener('error', () => reject(new Error('video cannot be read')), {
      once: true,
      signal,
    });
  });
}

/** Only draws: a result from another origin may be painted, but its canvas is never read back. */
function draw(video: HTMLVideoElement, canvas: HTMLCanvasElement | undefined) {
  if (!canvas) return;
  canvas.width = SAMPLE_WIDTH_PX;
  canvas.height = Math.round((SAMPLE_WIDTH_PX * props.video.height) / props.video.width);
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
}

/** One hidden video seeks from frame to frame; a newer video ends the run. */
async function sample() {
  sampler?.abort();
  const { signal } = (sampler = new AbortController());
  drawnCount.value = 0;
  hasFailed.value = false;
  if (!props.durationSec) return;
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  signal.addEventListener('abort', () => video.removeAttribute('src'), { once: true });
  try {
    video.src = props.src;
    await once(video, 'loadeddata', signal);
    for (const [index, time] of times.value.entries()) {
      video.currentTime = time;
      await once(video, 'seeked', signal);
      draw(video, canvases.value?.[index]);
      drawnCount.value = index + 1;
    }
  } catch (error) {
    log.warn('filmstrip sampling failed', { error });
    hasFailed.value = true;
  }
}

watch([() => props.src, () => props.durationSec], () => void sample(), {
  immediate: true,
  flush: 'post',
});
onBeforeUnmount(() => sampler?.abort());
</script>

<template>
  <section
    v-if="!hasFailed"
    class="tw-flex tw-flex-col tw-gap-2 lg:tw-flex-row-reverse lg:tw-items-center lg:tw-justify-end lg:tw-gap-4"
    aria-label="Frames from the video"
    data-testid="watermark-filmstrip"
  >
    <p class="tw-m-0 tw-max-w-[24ch] tw-text-xs tw-text-ink-muted max-lg:tw-max-w-none">
      {{ caption }}
    </p>
    <ol
      class="strip tw-m-0 tw-flex tw-min-w-0 tw-list-none tw-gap-1.5 tw-p-0"
      :style="{ '--ratio': video.width / video.height }"
    >
      <li v-for="(time, index) in times" :key="index" class="frame tw-min-w-0">
        <button
          type="button"
          :aria-label="`Go to ${formatTimeCode(time)}`"
          :disabled="disabled"
          class="frame__button tw-relative tw-block tw-w-full tw-overflow-hidden tw-rounded-chip tw-border-0 tw-bg-surface-2 tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:enabled:-tw-translate-y-px active:enabled:tw-scale-[0.98] disabled:tw-opacity-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:enabled:tw-translate-y-0 motion-reduce:active:enabled:tw-scale-100"
          data-testid="watermark-filmstrip-frame"
          @click="$emit('seek', time)"
        >
          <canvas
            ref="canvases"
            aria-hidden="true"
            class="tw-block tw-h-full tw-w-full tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
            :class="index < drawnCount ? 'tw-opacity-100' : 'tw-opacity-0'"
          />
          <VideoMark
            v-if="mark?.text.trim()"
            aria-hidden="true"
            :text="mark.text"
            :size="mark.size"
            :video="video"
          />
        </button>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.frame {
  flex-shrink: 1;
  width: calc(4.5rem * var(--ratio));
}

.frame__button {
  aspect-ratio: var(--ratio);
  container-type: size;
}
</style>
