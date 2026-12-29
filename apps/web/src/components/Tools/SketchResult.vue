<script setup lang="ts">
/** The finished picture over the sketch it came from. Square, so neither side is cropped (M8, M16). */
import { computed } from 'vue';

import type { SketchInputMode } from '@/composables/useSketchInput';

import BeforeAfter from './BeforeAfter.vue';
import { SKETCH_BLEND_CLASS, SKETCH_PAPER_CLASS, UPLOAD_BLEND_CLASS } from './sketchPaper';

const props = defineProps<{ beforeUrl: string; beforeMode: SketchInputMode; resultUrl: string }>();

const blendClass = computed(() =>
  props.beforeMode === 'draw' ? SKETCH_BLEND_CLASS : UPLOAD_BLEND_CLASS,
);
const beforeAlt = computed(() =>
  props.beforeMode === 'draw' ? 'Your sketch' : 'The image you uploaded',
);
</script>

<template>
  <div
    class="tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center"
    :class="SKETCH_PAPER_CLASS"
    data-testid="sketch-result"
  >
    <div
      class="result-arrive tw-aspect-square tw-h-full tw-max-w-full tw-overflow-hidden max-sm:tw-h-auto max-sm:tw-w-[min(100%,var(--paper-max-height))]"
      :class="SKETCH_PAPER_CLASS"
    >
      <BeforeAfter
        :before-src="beforeUrl"
        :after-src="resultUrl"
        :before-alt="beforeAlt"
        after-alt="Image generated from your sketch"
        before-label="Your sketch"
        after-label="Result"
        label="Compare your sketch with the result"
        :before-class="blendClass"
      />
    </div>
  </div>
</template>

<style scoped>
.result-arrive {
  animation: result-arrive var(--tw-duration-slow) var(--tw-ease-out-expo) both;
}

@keyframes result-arrive {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

@keyframes result-fade {
  from {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .result-arrive {
    animation: result-fade 150ms var(--tw-ease-out-expo) both;
  }
}
</style>
