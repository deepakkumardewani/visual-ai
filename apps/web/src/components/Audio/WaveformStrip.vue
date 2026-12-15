<script lang="ts">
/**
 * Waveform bars for one track (R61, R62): real peaks once decoded, the seeded placeholder while
 * computing or after a decode failure, with the bar count and box fixed so nothing shifts.
 *
 * Presentational: the host passes `progress` (0-1) and `loaded` (this track is the one in the
 * player). Only a loaded strip seeks, by click or drag, emitting a 0-1 ratio. The strip is not
 * focusable; keyboard seek stays on the player. The row hover wash (M4) belongs to the host row's
 * background; a seekable strip deepens its unplayed bars on its own hover as seek feedback.
 */
/** Matches the mockup row strip (72 bars). */
const DEFAULT_BARS = 72;
/** Silence still reads as a dot and loud peaks keep a little headroom. */
const MIN_SCALE = 0.14;
const MAX_SCALE = 0.9;
/**
 * Below this loudest peak a decode carries no usable shape (a silent or broken stream), so the
 * strip keeps the seeded placeholder rather than a flat row of dots that reads as dead.
 */
const SILENT_PEAK = 0.01;

/** Max-pools longer arrays and linearly interpolates shorter ones, so the bar count never varies. */
function resample(peaks: number[], count: number): number[] {
  if (peaks.length === 0) return Array.from({ length: count }, () => 0);
  if (peaks.length >= count) {
    const step = peaks.length / count;
    return Array.from({ length: count }, (_, index) =>
      Math.max(0, ...peaks.slice(Math.floor(index * step), Math.floor((index + 1) * step))),
    );
  }
  const last = peaks.length - 1;
  return Array.from({ length: count }, (_, index) => {
    const position = count === 1 ? 0 : (index * last) / (count - 1);
    const low = Math.floor(position);
    const high = Math.min(low + 1, last);
    return peaks[low] + (peaks[high] - peaks[low]) * (position - low);
  });
}

/**
 * Exactly `count` levels (stable layout while placeholder becomes real), scaled so the loudest bar
 * is full height: quiet tracks still show their shape and every strip shares one visual range.
 */
function toLevels(peaks: number[], count: number): number[] {
  const levels = resample(peaks, count);
  const loudest = Math.max(0, ...levels);
  return loudest > 0 ? levels.map((level) => level / loudest) : levels;
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue';

import { usePeaks } from '@/composables/usePeaks';
import { placeholderPeaks } from '@/utils/peaks';

const props = withDefaults(
  defineProps<{
    /** Audio URL to decode; null keeps the placeholder. */
    src: string | null;
    /** Placeholder seed: the cover seed (asset id plus prompt), so it matches the sleeve. */
    seed: string;
    /** Played fraction, 0-1. Ignored unless `loaded`. */
    progress?: number;
    /** True only for the track currently in the player; gates seeking and the played tint. */
    loaded?: boolean;
    /** Bars drawn, always exactly this many: peaks are resampled to fit (pick fewer on narrow strips). */
    bars?: number;
  }>(),
  { progress: 0, loaded: false, bars: DEFAULT_BARS },
);

const emit = defineEmits<{ seek: [ratio: number] }>();

const root = ref<HTMLElement | null>(null);
const { peaks, isPlaceholder } = usePeaks(
  () => props.src,
  () => props.seed,
  root,
);
const isDragging = ref(false);

const hasSignal = computed(() => Math.max(0, ...peaks.value) >= SILENT_PEAK);
const showsPlaceholder = computed(() => isPlaceholder.value || !hasSignal.value);
const shownPeaks = computed(() => (hasSignal.value ? peaks.value : placeholderPeaks(props.seed)));
const levels = computed(() => toLevels(shownPeaks.value, props.bars));
const playedBars = computed(() =>
  props.loaded ? Math.round(clamp01(props.progress) * levels.value.length) : 0,
);

function barScale(level: number): string {
  return `scaleY(${MIN_SCALE + clamp01(level) * (MAX_SCALE - MIN_SCALE)})`;
}

function ratioAt(event: PointerEvent): number {
  const box = root.value?.getBoundingClientRect();
  if (!box || box.width === 0) return 0;
  return clamp01((event.clientX - box.left) / box.width);
}

function onPointerDown(event: PointerEvent) {
  if (!props.loaded || event.button !== 0) return;
  // The row's own click (play / pause) must not fire for a seek on the loaded track.
  event.stopPropagation();
  isDragging.value = true;
  root.value?.setPointerCapture(event.pointerId);
  emit('seek', ratioAt(event));
}

function onPointerMove(event: PointerEvent) {
  if (isDragging.value) emit('seek', ratioAt(event));
}

function endDrag(event: PointerEvent) {
  if (!isDragging.value) return;
  isDragging.value = false;
  if (root.value?.hasPointerCapture(event.pointerId))
    root.value.releasePointerCapture(event.pointerId);
}

function onClick(event: MouseEvent) {
  if (props.loaded) event.stopPropagation();
}
</script>

<template>
  <div
    ref="root"
    class="tw-group/strip tw-flex tw-h-8 tw-w-full tw-min-w-0"
    :class="loaded ? 'tw-cursor-pointer tw-touch-pan-y' : ''"
    :data-placeholder="showsPlaceholder ? 'true' : undefined"
    :data-loaded="loaded ? 'true' : undefined"
    aria-hidden="true"
    data-testid="waveform-strip"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="endDrag"
    @pointercancel="endDrag"
    @click="onClick"
  >
    <!-- Equal slots keep the mockup's 2:1 bar-to-gap rhythm; the cap stops wide strips going chunky. -->
    <span
      v-for="(level, index) in levels"
      :key="index"
      class="tw-flex tw-h-full tw-min-w-0 tw-flex-1 tw-justify-center"
    >
      <span
        class="tw-block tw-h-full tw-w-2/3 tw-max-w-1 tw-rounded-full tw-bg-current tw-transition-[transform,opacity] tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:tw-ease-studio-out-expo"
        :class="
          index < playedBars
            ? 'tw-text-accent tw-opacity-100'
            : ['tw-text-ink-muted tw-opacity-30', loaded ? 'group-hover/strip:tw-opacity-60' : '']
        "
        :style="{ transform: barScale(level) }"
      />
    </span>
  </div>
</template>
