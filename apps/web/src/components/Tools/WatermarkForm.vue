<script setup lang="ts">
/**
 * The watermark's controls. `bar` lays them out in the inspector strip under the stage, `sheet`
 * stacks them at touch size in the settings sheet. The photo itself is the preview.
 */
import { computed } from 'vue';

import {
  IMAGE_WATERMARK_OPACITY,
  IMAGE_WATERMARK_SCALE,
  IMAGE_WATERMARK_TEXT_LIMIT,
  type ImageWatermarkPosition,
} from '@visual-ai/shared';

import AnchorGrid from './AnchorGrid.vue';
import ToolSlider from './ToolSlider.vue';
import ToolTextField from './ToolTextField.vue';
import { positionLabel } from './watermarkGeometry';

const SLIDER_STEP = 0.01;

const props = withDefaults(defineProps<{ layout?: 'bar' | 'sheet'; textError?: string }>(), {
  layout: 'bar',
  textError: '',
});

const text = defineModel<string>('text', { required: true });
const position = defineModel<ImageWatermarkPosition>('position', { required: true });
const scale = defineModel<number>('scale', { required: true });
const opacity = defineModel<number>('opacity', { required: true });

const isSheet = computed(() => props.layout === 'sheet');
</script>

<template>
  <div
    data-testid="watermark-form"
    :class="isSheet ? 'tw-flex tw-flex-col tw-gap-5' : 'tw-contents'"
  >
    <ToolTextField
      v-model="text"
      label="Text"
      placeholder="Your name or studio"
      :maxlength="IMAGE_WATERMARK_TEXT_LIMIT"
      :error="textError"
      test-id="watermark-text"
      :class="!isSheet && 'tw-min-w-[13.75rem] tw-flex-1'"
    />
    <div :class="isSheet && 'tw-flex tw-items-center tw-justify-between tw-gap-4'">
      <div>
        <p class="tw-m-0 tw-mb-1.5 tw-text-[0.78125rem] tw-font-semibold tw-text-ink-muted">
          Position
        </p>
        <p v-if="isSheet" class="tw-m-0 tw-text-sm tw-text-ink-primary first-letter:tw-uppercase">
          {{ positionLabel(position) }}
        </p>
      </div>
      <AnchorGrid v-model="position" :size="isSheet ? 'lg' : 'sm'" />
    </div>
    <ToolSlider
      v-model="scale"
      label="Size"
      :min="IMAGE_WATERMARK_SCALE.min"
      :max="IMAGE_WATERMARK_SCALE.max"
      :step="SLIDER_STEP"
      test-id="watermark-scale"
      :class="!isSheet && 'tw-w-36'"
    />
    <ToolSlider
      v-model="opacity"
      label="Opacity"
      :min="IMAGE_WATERMARK_OPACITY.min"
      :max="IMAGE_WATERMARK_OPACITY.max"
      :step="SLIDER_STEP"
      test-id="watermark-opacity"
      :class="!isSheet && 'tw-w-36'"
    />
  </div>
</template>
