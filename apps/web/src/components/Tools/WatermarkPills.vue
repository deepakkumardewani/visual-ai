<script lang="ts">
/** The control a pill puts the focus on once the settings sheet is open. */
export type WatermarkControl = 'text' | 'position' | 'size';
</script>

<script setup lang="ts">
/** Below 1024px: what the watermark is set to. Every pill opens the settings sheet (R95). */
import { computed } from 'vue';

import type { ImageWatermarkPosition } from '@visual-ai/shared';

import PillButton from '@/components/Studio/PillButton.vue';

import { positionLabel } from './watermarkGeometry';

/** Keeps the three pills on one line at 375px. */
const TEXT_PREVIEW_CHARS = 9;

const props = defineProps<{
  text: string;
  position: ImageWatermarkPosition;
  /** The settings sheet is open. */
  expanded: boolean;
  /** id of the settings sheet. */
  panelId: string;
}>();

defineEmits<{ open: [control: WatermarkControl] }>();

const textPreview = computed(() => {
  const text = props.text.trim();
  if (!text) return 'Add text';
  return text.length > TEXT_PREVIEW_CHARS
    ? `${text.slice(0, TEXT_PREVIEW_CHARS).trimEnd()}…`
    : text;
});
const placement = computed(() => {
  const label = positionLabel(props.position);
  return label.charAt(0).toUpperCase() + label.slice(1);
});
</script>

<template>
  <div class="tw-flex tw-flex-wrap tw-gap-2" role="group" aria-label="Watermark settings">
    <PillButton
      name="Text"
      :label="textPreview"
      :expanded="expanded"
      :aria-controls="panelId"
      data-pill="text"
      @click="$emit('open', 'text')"
    />
    <PillButton
      name="Position"
      :label="placement"
      :expanded="expanded"
      :aria-controls="panelId"
      data-pill="position"
      @click="$emit('open', 'position')"
    />
    <PillButton
      name="Size and opacity"
      label="Settings"
      :expanded="expanded"
      :aria-controls="panelId"
      data-pill="settings"
      @click="$emit('open', 'size')"
    />
  </div>
</template>
