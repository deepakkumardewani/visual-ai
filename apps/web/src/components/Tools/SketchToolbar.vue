<script lang="ts">
/** The three brush sizes, in canvas pixels, with the dot that stands for each. */
const BRUSH_SIZES = [
  { value: 4, label: 'Thin', dotClass: 'tw-size-[0.1875rem]' },
  { value: 8, label: 'Medium', dotClass: 'tw-size-1.5' },
  { value: 24, label: 'Thick', dotClass: 'tw-size-2.5' },
] as const;

/** Radios keep arrow keys and one tab stop; the face is drawn by the span after the input. */
const FACE_CLASS =
  'tw-relative tw-isolate tw-grid tw-place-items-center tw-rounded-xl tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[""] hover:tw-text-ink-primary hover:before:tw-opacity-100 peer-checked:before:tw-bg-accent-subtle peer-checked:before:tw-opacity-100 peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:-tw-outline-offset-2 peer-focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:before:tw-duration-150';
/** Keyboard focus scrolls the whole face clear of the sticky phone bar, not just into the page. */
const CLEAR_OF_BAR_CLASS =
  'tw-scroll-mb-[calc(var(--tw-action-bar-offset)+var(--tw-player-offset)+3.75rem)]';
const SEPARATOR_CLASS =
  'tw-mx-0.5 tw-h-7 tw-w-px tw-bg-hairline sm:tw-mx-0 sm:tw-my-1 sm:tw-h-px sm:tw-w-7';
</script>

<script setup lang="ts">
/** The drafting rail: floats over the paper, never a block of its own under the canvas (R96). */
import { computed } from 'vue';

import type { SketchTool } from '@/composables/useSketchCanvas';

const tool = defineModel<SketchTool>('tool', { required: true });
const size = defineModel<number>('size', { required: true });
const props = defineProps<{ canUndo: boolean; canRedo: boolean; hasContent: boolean }>();
const emit = defineEmits<{ undo: []; redo: []; clear: [] }>();

const TOOLS: { value: SketchTool; label: string; path: string }[] = [
  {
    value: 'brush',
    label: 'Brush',
    path: 'M14.5 4.5l5 5-7.5 7.5-5-5zM7 12c-2 0-3 1.5-3 3.5S3 19 3 19s4 .5 5.5-1 1.5-3 1.5-3',
  },
  {
    value: 'eraser',
    label: 'Eraser',
    path: 'M8.5 19h11M4.6 14.6l8.8-8.8a2 2 0 0 1 2.8 0l2.4 2.4a2 2 0 0 1 0 2.8L12 17.6 8.5 19 4.6 15.1zM8.6 10.6l5.6 5.6',
  },
];

// Unavailable ones stay focusable: `disabled` would drop keyboard focus from the one just used up.
const actions = computed(() => [
  {
    id: 'undo',
    label: 'Undo',
    path: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    enabled: props.canUndo,
    run: () => emit('undo'),
  },
  {
    id: 'redo',
    label: 'Redo',
    path: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
    enabled: props.canRedo,
    run: () => emit('redo'),
  },
  {
    // No confirmation: Undo brings a cleared sketch back.
    id: 'clear',
    label: 'Clear canvas',
    path: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
    enabled: props.hasContent,
    run: () => emit('clear'),
  },
]);
</script>

<template>
  <div
    role="group"
    aria-label="Sketch tools"
    data-testid="sketch-toolbar"
    class="tw-flex tw-items-center tw-rounded-2xl tw-bg-canvas tw-p-1 tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline sm:tw-flex-col sm:tw-gap-0.5 sm:tw-p-1.5"
  >
    <div role="radiogroup" aria-label="Drawing tool" class="tw-flex sm:tw-flex-col sm:tw-gap-0.5">
      <label v-for="item in TOOLS" :key="item.value" class="tw-cursor-pointer" :title="item.label">
        <input
          v-model="tool"
          type="radio"
          name="sketch-tool"
          class="tw-peer tw-sr-only"
          :class="CLEAR_OF_BAR_CLASS"
          :value="item.value"
          :aria-label="item.label"
          :data-testid="`sketch-tool-${item.value}`"
        />
        <span
          :class="FACE_CLASS"
          class="tw-h-11 tw-w-10 rail-face active:tw-scale-[0.92] peer-checked:tw-text-ink-primary sm:tw-w-11 motion-reduce:active:tw-scale-100"
        >
          <svg
            viewBox="0 0 24 24"
            class="tw-size-[1.125rem]"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path :d="item.path" />
          </svg>
        </span>
      </label>
    </div>

    <span :class="SEPARATOR_CLASS" aria-hidden="true" />

    <div role="radiogroup" aria-label="Brush size" class="tw-flex sm:tw-flex-col">
      <label
        v-for="item in BRUSH_SIZES"
        :key="item.value"
        class="tw-cursor-pointer"
        :title="`${item.label} line`"
      >
        <input
          v-model="size"
          type="radio"
          name="sketch-size"
          class="tw-peer tw-sr-only"
          :class="CLEAR_OF_BAR_CLASS"
          :value="item.value"
          :aria-label="item.label"
          :data-testid="`sketch-size-${item.label.toLowerCase()}`"
        />
        <span
          :class="FACE_CLASS"
          class="tw-h-11 tw-w-9 rail-face active:tw-scale-90 peer-checked:tw-text-accent sm:tw-h-8 sm:tw-w-11 motion-reduce:active:tw-scale-100"
        >
          <span class="tw-rounded-full tw-bg-current" :class="item.dotClass" aria-hidden="true" />
        </span>
      </label>
    </div>

    <span :class="SEPARATOR_CLASS" aria-hidden="true" />

    <button
      v-for="action in actions"
      :key="action.id"
      type="button"
      class="tw-relative tw-isolate tw-grid tw-h-11 tw-w-10 rail-face tw-place-items-center tw-rounded-xl tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-[0.92] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-accent aria-disabled:tw-cursor-not-allowed aria-disabled:hover:tw-text-ink-muted aria-disabled:hover:before:tw-opacity-0 aria-disabled:active:tw-scale-100 sm:tw-w-11 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-150"
      :class="CLEAR_OF_BAR_CLASS"
      :aria-disabled="!action.enabled || undefined"
      :aria-label="action.label"
      :title="action.label"
      :data-testid="`sketch-${action.id}`"
      @click="action.enabled && action.run()"
    >
      <svg
        viewBox="0 0 24 24"
        class="tw-size-[1.125rem]"
        :class="{ 'tw-opacity-35': !action.enabled }"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path :d="action.path" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
/* Eight buttons in one row are wider than the paper on the narrowest phones. */
@media (max-width: 359px) {
  .rail-face {
    width: 2rem;
  }
}
</style>
