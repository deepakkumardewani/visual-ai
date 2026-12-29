<script setup lang="ts">
/** Draw / Upload. Floats on the paper; on a phone it sits beside the heading instead. */
import type { SketchInputMode } from '@/composables/useSketchInput';

import ToolSegmented from './ToolSegmented.vue';

const MODES = [
  { value: 'draw' as const, label: 'Draw' },
  { value: 'upload' as const, label: 'Upload' },
];

const mode = defineModel<SketchInputMode>({ required: true });
defineProps<{ floating?: boolean }>();
</script>

<template>
  <ToolSegmented
    v-model="mode"
    :floating="floating"
    label="Sketch source"
    :options="MODES"
    data-testid="sketch-mode-switch"
  >
    <template #icon="{ value }">
      <svg
        viewBox="0 0 24 24"
        class="tw-size-4 tw-shrink-0 [@media(max-width:359px)]:tw-hidden"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path v-if="value === 'draw'" d="M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3" />
        <path v-else d="M12 16V4M7 9l5-5 5 5M5 20h14" />
      </svg>
    </template>
  </ToolSegmented>
</template>
