<script setup lang="ts">
/**
 * Trim handles and the KEEP / REMOVE labels over the waveform (M24). It sits above the wave but
 * lets every pointer through except on the two grips, so selecting and seeking still work.
 * Positions come from the visible time window, which keeps them right when zoomed and scrolled.
 */
import { computed } from 'vue';

import {
  keptDuration,
  removedRanges,
  stepOverCut,
  type EditState,
  type TimeRange,
} from '@/utils/audioEditMath';
import { formatTimeCode } from '@/utils/timeCode';

type Edge = 'start' | 'end';

const PERCENT = 100;
const HALF = 0.5;
const KEY_STEP_SEC = 1;
const KEY_FINE_STEP_SEC = 0.1;
const KEY_PAGE_SEC = 10;
/** Grip dots, as [x, y] in a 12 by 18 box. */
const GRIP_DOTS = [3, 9].flatMap((x) => [4, 9, 14].map((y) => [x, y] as const));

const props = defineProps<{
  /** The edit as shown, including a drag in progress. */
  edit: EditState;
  bounds: TimeRange;
  duration: number;
  /** Part of the file currently in view. */
  view: TimeRange;
}>();

const emit = defineEmits<{
  /** A handle is moving; nothing is recorded yet. */
  move: [range: TimeRange];
  commit: [];
  cancel: [];
  /** A handle outside the view got focus. */
  reveal: [time: number];
}>();

const viewLength = computed(() => Math.max(props.view.end - props.view.start, Number.EPSILON));
const ratioOf = (time: number) => (time - props.view.start) / viewLength.value;

const edges = computed(() => {
  const { start, end } = props.bounds;
  const startRatio = ratioOf(start);
  return [
    { id: 'start' as const, label: 'Trim start', time: start, ratio: startRatio, min: 0, max: end },
    {
      id: 'end' as const,
      label: 'Trim end',
      time: end,
      ratio: ratioOf(end),
      min: start,
      max: props.duration,
    },
  ].map((edge) => ({
    ...edge,
    isInView: edge.ratio >= 0 && edge.ratio <= 1,
    // When both grips meet near the right end, only the start one still has room to move.
    isOnTop: edge.id === 'start' && startRatio > HALF,
  }));
});

/** The visible part of `range` as left and width; null when it is scrolled out of view. */
function boxOf(range: TimeRange) {
  const left = Math.max(ratioOf(range.start), 0);
  const right = Math.min(ratioOf(range.end), 1);
  if (right <= left) return null;
  return { left: `${left * PERCENT}%`, width: `${(right - left) * PERCENT}%` };
}

const removedBoxes = computed(() =>
  removedRanges(props.edit, props.duration).flatMap((range) => boxOf(range) ?? []),
);

/** The KEEP label belongs to the longest kept part, so it never sits on removed audio. */
const keepBox = computed(() => {
  const [first, ...rest] = props.edit.segments;
  if (!first) return null;
  const longest = rest.reduce(
    (best, segment) => (segment.end - segment.start > best.end - best.start ? segment : best),
    first,
  );
  return boxOf(longest);
});

const groupLabel = computed(
  () =>
    `Trim, keeping ${formatTimeCode(props.bounds.start)} to ${formatTimeCode(props.bounds.end)}`,
);

let drag: { edge: Edge; x: number; bounds: TimeRange; width: number } | null = null;

function moveTo(edge: Edge, time: number, from: TimeRange = props.bounds) {
  emit('move', { ...from, [edge]: time });
}

function onPointerDown(event: PointerEvent, edge: Edge) {
  if (event.button !== 0) return;
  const handle = event.currentTarget as HTMLElement;
  handle.setPointerCapture(event.pointerId);
  const width = handle.parentElement?.clientWidth || 1;
  drag = { edge, x: event.clientX, bounds: { ...props.bounds }, width };
}

function onPointerMove(event: PointerEvent) {
  if (!drag) return;
  const seconds = ((event.clientX - drag.x) / drag.width) * viewLength.value;
  moveTo(drag.edge, drag.bounds[drag.edge] + seconds, drag.bounds);
}

function onPointerUp() {
  if (!drag) return;
  drag = null;
  emit('commit');
}

function onPointerCancel() {
  if (!drag) return;
  drag = null;
  emit('cancel');
}

/** Keys let go mid-drag must not split the drag into two undo steps. */
function commitKeys() {
  if (!drag) emit('commit');
}

function onKeydown(event: KeyboardEvent, edge: Edge) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const step = event.shiftKey ? KEY_FINE_STEP_SEC : KEY_STEP_SEC;
  const time = props.bounds[edge];
  const targets: Record<string, number> = {
    ArrowLeft: time - step,
    ArrowDown: time - step,
    ArrowRight: time + step,
    ArrowUp: time + step,
    PageDown: time - KEY_PAGE_SEC,
    PageUp: time + KEY_PAGE_SEC,
    Home: 0,
    End: props.duration,
  };
  if (!(event.key in targets)) return;
  event.preventDefault();
  moveTo(edge, stepOverCut(props.edit, edge, targets[event.key]));
}
</script>

<template>
  <div role="group" :aria-label="groupLabel" class="trim-handles" data-testid="trim-handles">
    <span
      v-for="(box, index) in removedBoxes"
      :key="index"
      class="trim-handles__part tw-items-center tw-text-ink-muted"
      :style="box"
      data-testid="trim-removed"
      aria-hidden="true"
      ><span class="trim-handles__label trim-handles__label--remove">Remove</span></span
    >
    <span
      v-if="keepBox"
      class="trim-handles__part tw-items-start tw-pt-1.5 tw-text-accent-text"
      :style="keepBox"
      aria-hidden="true"
      ><span
        class="trim-handles__label tw-rounded-full tw-bg-surface-2 tw-px-2 tw-tabular-nums"
        data-testid="trim-keep"
        >Keep {{ formatTimeCode(keptDuration(edit)) }}</span
      ></span
    >
    <div
      v-for="edge in edges"
      :key="edge.id"
      role="slider"
      tabindex="0"
      :aria-label="edge.label"
      :aria-valuemin="edge.min"
      :aria-valuemax="edge.max"
      :aria-valuenow="edge.time"
      :aria-valuetext="formatTimeCode(edge.time)"
      :data-testid="`trim-${edge.id}`"
      class="trim-handles__hit tw-group focus-visible:tw-outline-none"
      :class="{
        'tw-pointer-events-none tw-opacity-0': !edge.isInView,
        'tw-z-10': edge.isOnTop,
      }"
      :style="{ '--trim-ratio': edge.ratio }"
      @pointerdown="onPointerDown($event, edge.id)"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @keydown="onKeydown($event, edge.id)"
      @keyup="commitKeys"
      @blur="commitKeys"
      @focus="!edge.isInView && emit('reveal', edge.time)"
    >
      <span
        class="trim-handles__grip tw-bg-accent tw-text-on-accent tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo group-hover:tw-scale-x-110 group-active:tw-scale-x-125 motion-reduce:tw-transition-none motion-reduce:group-hover:tw-scale-x-100 motion-reduce:group-active:tw-scale-x-100"
      >
        <svg
          class="tw-h-[1.125rem] tw-w-3"
          viewBox="0 0 12 18"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle v-for="[x, y] in GRIP_DOTS" :key="`${x}-${y}`" :cx="x" :cy="y" r="1.1" />
        </svg>
      </span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.trim-handles {
  position: absolute;
  inset: 0 0 auto;
  // The waveform's height; the timeline under it stays uncovered.
  height: var(--waveform-height);
  overflow: clip;
  pointer-events: none;
  container-type: inline-size;
}

.trim-handles__part {
  position: absolute;
  inset-block: 0;
  display: flex;
  justify-content: center;
  overflow: hidden;
  container-type: inline-size;
}

.trim-handles__label {
  display: none;
  font-size: 0.6875rem;
  font-weight: 700;
  line-height: 1.125rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  white-space: nowrap;

  // A part too narrow for its label shows only the shading; the Keep pill needs more room.
  @container (min-width: 5.5rem) {
    display: block;
  }
}

.trim-handles__label--remove {
  @container (min-width: 4rem) {
    display: block;
  }
}

// The 44px touch area stays inside the waveform at both ends while the grip marks the exact edge.
.trim-handles__hit {
  --trim-hit: 2.75rem;
  --trim-grip: 0.875rem;
  --trim-x: calc(var(--trim-ratio) * 100cqw);
  --trim-left: clamp(
    0px,
    calc(var(--trim-x) - var(--trim-hit) / 2),
    calc(100cqw - var(--trim-hit))
  );

  position: absolute;
  inset-block: 0;
  left: var(--trim-left);
  width: var(--trim-hit);
  cursor: ew-resize;
  pointer-events: auto;
  touch-action: none;
}

.trim-handles__hit:focus-visible .trim-handles__grip {
  outline: 2px solid rgb(var(--tw-ink-primary));
  outline-offset: 2px;
}

.trim-handles__grip {
  position: absolute;
  inset-block: 0;
  left: calc(
    clamp(0px, calc(var(--trim-x) - var(--trim-grip) / 2), calc(100cqw - var(--trim-grip))) - var(
        --trim-left
      )
  );
  display: grid;
  width: var(--trim-grip);
  place-items: center;
  border-radius: 0.375rem;
}
</style>
