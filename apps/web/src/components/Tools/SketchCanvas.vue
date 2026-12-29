<script setup lang="ts">
/**
 * The drawable square, blended onto the stage's dotted paper: the bitmap itself stays black ink on
 * white, because that is the file the model gets.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';

import { SKETCH_CANVAS_SIZE, type useSketchCanvas } from '@/composables/useSketchCanvas';

import { SKETCH_BLEND_CLASS } from './sketchPaper';

const canvasEl = defineModel<HTMLCanvasElement | null>('canvas', {
  required: true,
});
const props = defineProps<{ sketch: ReturnType<typeof useSketchCanvas> }>();

const localRef = ref<HTMLCanvasElement | null>(null);

onMounted(() => {
  canvasEl.value = localRef.value;
  props.sketch.redraw();
});

// The next canvas may already have taken the model over during a cross-fade.
onBeforeUnmount(() => {
  if (canvasEl.value === localRef.value) canvasEl.value = null;
});
</script>

<template>
  <!-- On a phone: the paper's height less the padding and rail strip SketchPaperStage keeps. -->
  <div
    class="tw-relative tw-aspect-square tw-h-full tw-max-w-full max-sm:tw-h-auto max-sm:tw-w-[min(100%,calc(var(--paper-max-height)-4.75rem))]"
  >
    <!-- touch-action none keeps a finger or pen drawing instead of scrolling the page. -->
    <canvas
      ref="localRef"
      class="tw-block tw-h-full tw-w-full tw-cursor-crosshair tw-touch-none"
      :class="SKETCH_BLEND_CLASS"
      :width="SKETCH_CANVAS_SIZE"
      :height="SKETCH_CANVAS_SIZE"
      role="img"
      aria-label="Sketch canvas. Draw with a mouse, finger or pen; tools are in the toolbar."
      data-testid="sketch-canvas"
      @pointerdown.prevent="sketch.start"
      @pointermove="sketch.move"
      @pointerup="sketch.end"
      @pointercancel="sketch.end"
    />
    <!-- Crop marks: the picture is square, the paper around it is not. -->
    <svg
      viewBox="0 0 100 100"
      class="tw-pointer-events-none tw-absolute tw-inset-0 tw-h-full tw-w-full tw-text-ink-faint/60"
      fill="none"
      stroke="currentColor"
      stroke-width="1"
      aria-hidden="true"
    >
      <path vector-effect="non-scaling-stroke" d="M1 4V1h3M96 1h3v3M99 96v3h-3M4 99H1v-3" />
    </svg>
    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-150"
      leave-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-150"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div
        v-if="!sketch.hasContent.value"
        class="sketch-hint tw-pointer-events-none tw-absolute tw-inset-x-0 tw-bottom-[22%] tw-px-4 tw-text-center tw-text-ink-muted"
        data-testid="sketch-hint"
      >
        <p class="tw-m-0 tw-font-display tw-text-[1.375rem] tw-leading-tight">
          Draw anything. A few lines is enough.
        </p>
        <p class="sketch-hint-more tw-m-0 tw-mt-1.5 tw-text-sm">
          Or switch to Upload and drop a photo of a paper sketch.
        </p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* The square is small on a short phone, and the switch beside the heading already says Upload. */
@media (max-width: 639.98px) and (max-height: 799px) {
  .sketch-hint {
    inset-block: 0;
    align-content: center;
    display: grid;
  }

  .sketch-hint-more {
    display: none;
  }
}
</style>
