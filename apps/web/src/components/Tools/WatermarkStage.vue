<script lang="ts">
/** Edit: the live mark. Before: the bare photo. Result: the finished file against the photo. */
export type WatermarkView = 'edit' | 'before' | 'result';

/** The mark is sized as a share of the photo's width; the model's own sizing is authoritative. */
const TEXT_WIDTH_SHARE = 30;
const DEFAULT_RATIO = 16 / 9;
</script>

<script setup lang="ts">
/**
 * The photo is the stage. The watermark sits on it live, follows the controls in the same frame,
 * and is placed by dragging it (or with the arrow keys) onto one of nine anchors.
 */
import { computed, nextTick, ref, watch } from 'vue';

import { IMAGE_WATERMARK_POSITIONS, type ImageWatermarkPosition } from '@visual-ai/shared';

import BeforeAfter from './BeforeAfter.vue';
import {
  anchorStyle,
  nearestPosition,
  type Point,
  positionAfterKey,
  positionLabel,
} from './watermarkGeometry';

const props = defineProps<{
  src: string;
  alt: string;
  text: string;
  scale: number;
  opacity: number;
  view: WatermarkView;
  /** The finished file, once there is one. */
  resultUrl?: string;
}>();

const emit = defineEmits<{ 'result-error': [] }>();
const position = defineModel<ImageWatermarkPosition>('position', { required: true });

const NO_OFFSET: Point = { x: 0, y: 0 };

const photo = ref<HTMLElement | null>(null);
const mark = ref<HTMLElement | null>(null);
const ratio = ref(DEFAULT_RATIO);
const offset = ref<Point>(NO_OFFSET);
const isDragging = ref(false);
/** Only the glide onto an anchor is tweened: the pointer is followed directly (M16). */
const isSettling = ref(false);
const target = ref<ImageWatermarkPosition | null>(null);
let grabbedAt: Point = NO_OFFSET;

const hasMark = computed(() => props.view === 'edit' && Boolean(props.text.trim()));
const showsResult = computed(() => props.view === 'result' && Boolean(props.resultUrl));
const placement = computed(() => anchorStyle(position.value, offset.value));
const markLabel = computed(
  () => `Watermark, ${positionLabel(position.value)}. Drag or use arrow keys to move`,
);

const dragHint = computed(() =>
  target.value ? `Snaps to ${positionLabel(target.value)}` : 'Drag to place',
);
/** On small screens the hint would cover a mark in the top row, so it moves below it. */
const isTargetInTopRow = computed(() => (target.value ?? position.value).startsWith('top'));

function onPhotoLoad(event: Event) {
  const { naturalWidth, naturalHeight } = event.target as HTMLImageElement;
  if (naturalWidth && naturalHeight) ratio.value = naturalWidth / naturalHeight;
}

/** Moves to an anchor, gliding there from wherever the mark is on screen now. */
async function settleOn(next: ImageWatermarkPosition) {
  const from = mark.value?.getBoundingClientRect();
  isSettling.value = false;
  offset.value = NO_OFFSET;
  position.value = next;
  await nextTick();
  const to = mark.value?.getBoundingClientRect();
  if (!from || !to || (from.left === to.left && from.top === to.top)) return;
  offset.value = { x: from.left - to.left, y: from.top - to.top };
  await nextTick();
  // Commits the starting place, so the transition has something to run from.
  mark.value?.getBoundingClientRect();
  isSettling.value = true;
  offset.value = NO_OFFSET;
}

function anchorUnder(pointer: Point): ImageWatermarkPosition | null {
  if (!mark.value || !photo.value) return null;
  return nearestPosition({
    mark: mark.value.getBoundingClientRect(),
    photo: photo.value.getBoundingClientRect(),
    pointer,
  });
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  mark.value?.setPointerCapture(event.pointerId);
  isSettling.value = false;
  isDragging.value = true;
  grabbedAt = { x: event.clientX, y: event.clientY };
  target.value = position.value;
}

async function onPointerMove(event: PointerEvent) {
  if (!isDragging.value) return;
  const pointer = { x: event.clientX, y: event.clientY };
  offset.value = { x: pointer.x - grabbedAt.x, y: pointer.y - grabbedAt.y };
  await nextTick();
  if (isDragging.value) target.value = anchorUnder(pointer);
}

function onPointerUp(event: PointerEvent) {
  if (!isDragging.value) return;
  const next = anchorUnder({ x: event.clientX, y: event.clientY }) ?? position.value;
  endDrag();
  void settleOn(next);
}

function endDrag() {
  isDragging.value = false;
  target.value = null;
}

function onPointerCancel() {
  if (!isDragging.value) return;
  endDrag();
  void settleOn(position.value);
}

// A mark that goes away mid-drag never hears its release (a run finishing swaps the view).
watch(hasMark, (isShown) => {
  if (isShown) return;
  endDrag();
  isSettling.value = false;
  offset.value = NO_OFFSET;
});

function onKeydown(event: KeyboardEvent) {
  const next = positionAfterKey(position.value, event.key);
  if (!next) return;
  event.preventDefault();
  void settleOn(next);
}
</script>

<template>
  <div class="stage-room tw-grid tw-h-full tw-w-full tw-place-items-center">
    <div
      ref="photo"
      class="photo tw-relative tw-overflow-hidden"
      :style="{ '--ratio': ratio }"
      data-testid="watermark-preview"
    >
      <img
        :src="src"
        :alt="alt"
        draggable="false"
        class="tw-block tw-h-full tw-w-full tw-select-none tw-object-contain"
        @load="onPhotoLoad"
      />

      <div
        class="tw-pointer-events-none tw-absolute tw-inset-x-[4%] tw-inset-y-[6%] tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        :class="isDragging ? 'tw-opacity-100' : 'tw-opacity-0'"
        data-testid="watermark-anchors"
        aria-hidden="true"
      >
        <span
          v-for="(anchor, index) in IMAGE_WATERMARK_POSITIONS"
          :key="anchor"
          class="tw-absolute -tw-ml-1.5 -tw-mt-1.5 tw-h-3 tw-w-3 tw-rounded-full tw-ring-2 tw-ring-[rgb(var(--tw-on-scrim))] tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
          :class="
            anchor === target
              ? 'tw-scale-150 tw-bg-accent'
              : 'tw-scale-100 tw-bg-[rgb(var(--tw-scrim)/0.45)]'
          "
          :style="{ left: `${(index % 3) * 50}%`, top: `${Math.floor(index / 3) * 50}%` }"
        />
      </div>

      <div
        v-if="hasMark"
        ref="mark"
        role="button"
        tabindex="0"
        :aria-label="markLabel"
        aria-roledescription="draggable watermark"
        data-testid="watermark-mark"
        :data-position="position"
        class="mark tw-absolute tw-max-w-[92%] tw-touch-none tw-select-none tw-rounded-lg focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="[
          isDragging ? 'tw-cursor-grabbing' : 'tw-cursor-grab',
          isSettling && 'mark--settling',
        ]"
        :style="placement"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerCancel"
        @keydown="onKeydown"
      >
        <span
          class="mark__box tw-block tw-rounded-lg tw-px-2.5 tw-py-1.5 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-none"
          :class="isDragging && 'tw-scale-[1.04] motion-reduce:tw-scale-100'"
        >
          <span
            class="mark__text tw-block tw-truncate tw-font-semibold"
            :style="{ fontSize: `${scale * TEXT_WIDTH_SHARE}cqw`, opacity }"
            data-testid="watermark-mark-text"
            >{{ text }}</span
          >
        </span>
      </div>

      <Transition
        enter-active-class="tw-transition-[transform,opacity] tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast"
        leave-active-class="tw-transition-opacity tw-duration-studio-slow tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
        enter-from-class="tw-scale-90 tw-opacity-0 motion-reduce:tw-scale-100"
        leave-to-class="tw-opacity-0"
      >
        <BeforeAfter
          v-if="showsResult && resultUrl"
          class="!tw-absolute tw-inset-0"
          :before-src="src"
          :after-src="resultUrl"
          before-alt="Your photo"
          after-alt="Your photo with the watermark"
          @error="emit('result-error')"
        />
      </Transition>
    </div>

    <span
      v-if="hasMark"
      class="tw-pointer-events-none tw-absolute tw-left-3.5 tw-top-3.5 tw-inline-flex tw-items-center tw-gap-1.5 tw-rounded-full tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-px-3 tw-py-1 tw-text-xs tw-font-semibold tw-text-[rgb(var(--tw-on-scrim))] tw-ring-1 tw-ring-[rgb(var(--tw-on-scrim)/0.24)]"
      :class="{ 'max-lg:tw-bottom-3.5 max-lg:tw-top-auto': isTargetInTopRow }"
    >
      <svg
        viewBox="0 0 24 24"
        class="tw-size-3.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M12 3.5v17M3.5 12h17M9.5 6L12 3.5 14.5 6M9.5 18l2.5 2.5 2.5-2.5M6 9.5L3.5 12 6 14.5M18 9.5l2.5 2.5-2.5 2.5"
        />
      </svg>
      {{ dragHint }}
    </span>
  </div>
</template>

<style scoped>
.stage-room {
  container-type: size;
}

/* The largest box of the photo's own shape that fits, so a corner anchor is the photo's corner. */
.photo {
  width: min(100cqw, 100cqh * var(--ratio));
  aspect-ratio: var(--ratio);
  container-type: inline-size;
}

.mark--settling {
  transition: transform var(--tw-duration-base) var(--tw-ease-out-expo);
}

.mark__box {
  color: rgb(var(--tw-on-scrim));
  box-shadow:
    0 0 0 1.5px rgb(var(--tw-on-scrim)),
    0 0 0 4px rgb(var(--tw-on-scrim) / 0.3);
}

.mark__text {
  line-height: 1.15;
  text-shadow: 0 1px 6px rgb(var(--tw-scrim) / 0.7);
}

@media (prefers-reduced-motion: reduce) {
  .mark--settling {
    transition: none;
  }
}
</style>
