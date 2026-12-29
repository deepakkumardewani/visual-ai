<script lang="ts">
/** M13: the drawing, the upload and the result swap in place. */
const FADE_CLASS =
  'tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-150';
</script>
<script setup lang="ts">
/** What lies on the paper: the drawing, the upload, the finished picture or an earlier image. */
import type { MediaAssetDto } from '@visual-ai/shared';

import type { useSketchCanvas } from '@/composables/useSketchCanvas';
import type { SketchInputMode, useSketchInput } from '@/composables/useSketchInput';

import SketchCanvas from './SketchCanvas.vue';
import { SKETCH_PAPER_CLASS } from './sketchPaper';
import SketchResult from './SketchResult.vue';
import SketchUpload from './SketchUpload.vue';
import ToolOutputView from './ToolOutputView.vue';

const canvasEl = defineModel<HTMLCanvasElement | null>('canvas', { required: true });
defineProps<{
  sketch: ReturnType<typeof useSketchCanvas>;
  input: ReturnType<typeof useSketchInput>;
  /** The finished picture, while it is the one on show. */
  result: MediaAssetDto | null;
  before: { url: string; mode: SketchInputMode } | null;
  /** An earlier image opened from the pane. */
  viewed: MediaAssetDto | null;
}>();
defineEmits<{ close: [] }>();
</script>

<template>
  <div class="tw-relative tw-h-full tw-w-full">
    <Transition
      :enter-active-class="FADE_CLASS"
      :leave-active-class="FADE_CLASS"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <div v-if="viewed" key="viewed" class="tw-absolute tw-inset-0" :class="SKETCH_PAPER_CLASS">
        <ToolOutputView :asset="viewed" close-label="Back to your sketch" @close="$emit('close')" />
      </div>
      <div v-else-if="result && before" key="result" class="tw-absolute tw-inset-0">
        <SketchResult
          :before-url="before.url"
          :before-mode="before.mode"
          :result-url="result.url"
        />
      </div>
      <!-- On a phone the strip at the bottom belongs to the tool rail, never to the picture. -->
      <div
        v-else-if="input.mode.value === 'draw'"
        key="draw"
        class="tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center max-sm:tw-px-2 max-sm:tw-pb-[4.25rem] max-sm:tw-pt-2"
        :class="SKETCH_PAPER_CLASS"
      >
        <SketchCanvas v-model:canvas="canvasEl" :sketch="sketch" />
      </div>
      <div v-else key="upload" class="tw-absolute tw-inset-0">
        <SketchUpload :input="input" />
      </div>
    </Transition>
  </div>
</template>
