<script setup lang="ts">
import { useMediaQuery, useResizeObserver } from '@vueuse/core';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin, { type Region } from 'wavesurfer.js/dist/plugins/regions.esm.js';
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline.esm.js';

import {
  MIN_REGION_SEC,
  clampKeptBounds,
  keptBounds,
  outputDuration,
  removedRanges,
  setKeptBounds,
  type EditState,
  type TimeRange,
} from '@/utils/audioEditMath';

import RangeRail from '@/components/Audio/RangeRail.vue';
import TimeCode from '@/components/Audio/TimeCode.vue';
import TrimHandles from '@/components/Audio/TrimHandles.vue';

const WAVEFORM_HEIGHT_PX = 96;
const MIN_ZOOM = 1;
const MAX_ZOOM = 20;
const SELECTION_ID = 'selection';
const STATIC_PREFIX = 'static-';
const BAR_WIDTH_PX = 2;
const BAR_GAP_PX = 1;
const FALLBACK_WIDTH_PX = 320;

const props = defineProps<{
  media: HTMLAudioElement;
  peaks: number[];
  /** Duration of the original file; positions are always in original time. */
  sourceDuration: number;
  edit: EditState;
  region: TimeRange | null;
  title: string;
}>();

const emit = defineEmits<{
  'update:region': [region: TimeRange | null];
  /** A trim handle was let go at a new position. */
  'update:bounds': [bounds: TimeRange];
}>();

const host = ref<HTMLElement | null>(null);
const zoom = ref(MIN_ZOOM);
/** 0 at the widest view, 1 at the closest; drives the skinned track fill and thumb. */
const zoomRatio = computed(() => (zoom.value - MIN_ZOOM) / (MAX_ZOOM - MIN_ZOOM));
const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

/** The part of the file in view; the whole file until zoomed. */
const view = ref<TimeRange>({ start: 0, end: props.sourceDuration });
/** Where a trim handle is being dragged to; recorded as one edit when it is let go. */
const draftBounds = ref<TimeRange | null>(null);
const shownEdit = computed(() =>
  draftBounds.value ? setKeptBounds(props.edit, draftBounds.value) : props.edit,
);
const bounds = computed(() => keptBounds(shownEdit.value));

function revealTime(time: number) {
  surface?.setScrollTime(time);
}

function moveBounds(next: TimeRange) {
  draftBounds.value = clampKeptBounds(props.edit, next, props.sourceDuration);
}

function commitBounds() {
  const next = shownEdit.value === props.edit ? null : bounds.value;
  if (next) emit('update:bounds', next);
  draftBounds.value = null;
}

let isReady = false;
let surface: WaveSurfer | null = null;
let regions: ReturnType<typeof RegionsPlugin.create> | null = null;

/** Design tokens are `r g b` triplets, so the canvas gets the same colours as the page. */
function token(name: string, alpha = 1): string {
  const value = getComputedStyle(host.value ?? document.body)
    .getPropertyValue(name)
    .trim();
  return `rgb(${value} / ${alpha})`;
}

function selectionRegion(): Region | undefined {
  return regions?.getRegions().find((item) => item.id === SELECTION_ID);
}

function publishRegion(region: Region) {
  emit('update:region', { start: region.start, end: region.end });
}

function drawSelection() {
  if (!regions) return;
  const existing = selectionRegion();
  if (!props.region) {
    existing?.remove();
    return;
  }
  if (existing) {
    if (existing.start !== props.region.start || existing.end !== props.region.end) {
      existing.setOptions(props.region);
    }
    return;
  }
  regions.addRegion({ ...props.region, id: SELECTION_ID, color: token('--tw-accent', 0.25) });
}

/** Removed ranges and fades are drawn as passive overlays; the selection stays the only handle. */
function drawStaticRegions() {
  if (!regions) return;
  regions
    .getRegions()
    .filter((item) => item.id.startsWith(STATIC_PREFIX))
    .forEach((item) => item.remove());
  const removed = removedRanges(shownEdit.value, props.sourceDuration);
  const overlays = [
    ...removed.map((range) => ({ ...range, color: token('--tw-canvas', 0.8) })),
    ...shownEdit.value.fades.map((fade) => ({
      start: fade.start,
      end: fade.end,
      color: token('--tw-ink-muted', 0.18),
    })),
  ];
  overlays.forEach((overlay, index) => {
    const region = regions!.addRegion({
      ...overlay,
      id: `${STATIC_PREFIX}${index}`,
      drag: false,
      resize: false,
    });
    if (region.element) region.element.style.pointerEvents = 'none';
  });
}

function applyZoom() {
  const width = host.value?.clientWidth || FALLBACK_WIDTH_PX;
  surface?.zoom((width / props.sourceDuration) * zoom.value);
  // Scrolling reports its own window; a zoom that leaves the scroll at 0 does not.
  const length = props.sourceDuration / zoom.value;
  const start = Math.min(view.value.start, props.sourceDuration - length);
  view.value = { start, end: start + length };
}

function create() {
  if (!host.value) return;
  regions = RegionsPlugin.create();
  surface = WaveSurfer.create({
    container: host.value,
    media: props.media,
    peaks: [props.peaks],
    duration: props.sourceDuration,
    height: WAVEFORM_HEIGHT_PX,
    waveColor: token('--tw-accent'),
    progressColor: token('--tw-ink-primary'),
    cursorColor: token('--tw-ink-primary'),
    barWidth: BAR_WIDTH_PX,
    barGap: BAR_GAP_PX,
    autoplay: false,
    autoScroll: !reducedMotion.value,
    plugins: [regions, TimelinePlugin.create({ height: 20 })],
  });
  regions.enableDragSelection({
    id: SELECTION_ID,
    color: token('--tw-accent', 0.25),
    minLength: MIN_REGION_SEC,
  });
  regions.on('region-created', (region) => {
    if (region.id !== SELECTION_ID) return;
    regions
      ?.getRegions()
      .filter((item) => item.id === SELECTION_ID && item !== region)
      .forEach((item) => item.remove());
    publishRegion(region);
  });
  regions.on('region-updated', (region) => region.id === SELECTION_ID && publishRegion(region));
  surface.on('scroll', (start, end) => {
    view.value = { start, end };
  });
  surface.on('ready', () => {
    isReady = true;
    applyZoom();
    drawStaticRegions();
    drawSelection();
  });
}

onMounted(create);
useResizeObserver(host, () => {
  if (isReady) applyZoom();
});
onBeforeUnmount(() => {
  // destroy() leaves the shared media element alone: it belongs to the player store.
  surface?.destroy();
  surface = null;
  regions = null;
  isReady = false;
});

watch(() => props.region, drawSelection, { deep: true });
watch(() => [shownEdit.value.segments, shownEdit.value.fades], drawStaticRegions, { deep: true });
watch(zoom, applyZoom);
</script>

<template>
  <div class="tw-flex tw-flex-col tw-gap-2" data-testid="waveform-editor">
    <div class="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-text-xs tw-text-ink-muted">
      <span>
        Length
        <TimeCode data-testid="editor-duration" :seconds="outputDuration(shownEdit)" />
      </span>
      <label class="tw-flex tw-min-h-11 tw-items-center tw-gap-2">
        Zoom
        <!-- Token skin over a transparent native range: it keeps pointer, keyboard and a11y. -->
        <span
          class="tw-group tw-relative tw-h-11 tw-w-28 tw-rounded-chip has-[:focus-visible]:tw-outline has-[:focus-visible]:tw-outline-2 has-[:focus-visible]:tw-outline-offset-2 has-[:focus-visible]:tw-outline-accent"
        >
          <RangeRail :ratio="zoomRatio" />
          <input
            v-model.number="zoom"
            type="range"
            :min="MIN_ZOOM"
            :max="MAX_ZOOM"
            step="0.5"
            aria-label="Zoom waveform"
            :aria-valuetext="`${zoom}x`"
            class="tw-absolute tw-inset-0 tw-m-0 tw-size-full tw-cursor-pointer tw-appearance-none tw-bg-transparent tw-opacity-0 focus-visible:tw-outline-none"
          />
        </span>
      </label>
    </div>
    <div class="tw-relative" :style="{ '--waveform-height': `${WAVEFORM_HEIGHT_PX}px` }">
      <div
        ref="host"
        role="group"
        :aria-label="`Waveform of ${title}. Press [ and ] to set the selection start and end at the playhead.`"
        class="waveform-editor__host tw-w-full tw-overflow-hidden tw-rounded-card tw-bg-surface-2"
      />
      <TrimHandles
        v-if="bounds"
        class="tw-rounded-t-card"
        :edit="shownEdit"
        :bounds="bounds"
        :duration="sourceDuration"
        :view="view"
        @move="moveBounds"
        @commit="commitBounds"
        @cancel="draftBounds = null"
        @reveal="revealTime"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.waveform-editor__host {
  // Wavesurfer's layers carry z-indexes that would otherwise cover the trim handles.
  isolation: isolate;
  touch-action: pan-y;

  // Wavesurfer renders into a shadow root on a child div it creates, so ::part must target that
  // child (:deep) rather than the host. 44px keeps handles draggable by thumb, and !important
  // beats the inline 6px width the plugin sets.
  :deep(div)::part(region-handle) {
    width: 44px !important;
  }

  :deep(div)::part(region-handle):focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
  }
}
</style>
