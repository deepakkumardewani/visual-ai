<script setup lang="ts">
/**
 * All this tool lets you set: the text and its size. `bar` sits in the inspector strip, `sheet`
 * stacks in the settings sheet. The video itself is the preview.
 */
import { computed } from 'vue';

import { VIDEO_WATERMARK_SIZE, VIDEO_WATERMARK_TEXT_LIMIT } from '@visual-ai/shared';

import SizeStepper from './SizeStepper.vue';
import ToolTextField from './ToolTextField.vue';

const SIZE_STEP = 4;

const props = withDefaults(defineProps<{ layout?: 'bar' | 'sheet'; textError?: string }>(), {
  layout: 'bar',
  textError: '',
});

const text = defineModel<string>('text', { required: true });
const size = defineModel<number>('size', { required: true });

const isSheet = computed(() => props.layout === 'sheet');
</script>

<template>
  <div
    data-testid="video-watermark-form"
    :class="isSheet ? 'tw-flex tw-flex-col tw-gap-5' : 'tw-contents'"
  >
    <ToolTextField
      v-model="text"
      label="Text"
      placeholder="Your handle or name"
      :maxlength="VIDEO_WATERMARK_TEXT_LIMIT"
      :error="textError"
      test-id="video-watermark-text"
      :class="!isSheet && 'tw-min-w-[13.75rem] tw-flex-1'"
    />
    <SizeStepper
      v-model="size"
      label="Size"
      :min="VIDEO_WATERMARK_SIZE.min"
      :max="VIDEO_WATERMARK_SIZE.max"
      :step="SIZE_STEP"
      test-id="video-watermark-size"
    />
    <p v-if="isSheet" class="tw-m-0 tw-text-[0.8125rem] tw-text-ink-muted">
      Size is in pixels of your video. The spot is fixed by this tool: bottom right.
    </p>
  </div>
</template>
