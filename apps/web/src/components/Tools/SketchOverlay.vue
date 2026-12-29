<script setup lang="ts">
/** Floats on the paper: the Draw / Upload switch, the tool rail, or the way back from a result. */
import type { useSketchCanvas } from '@/composables/useSketchCanvas';
import type { SketchInputMode } from '@/composables/useSketchInput';

import SketchModeSwitch from './SketchModeSwitch.vue';
import SketchToolbar from './SketchToolbar.vue';

const mode = defineModel<SketchInputMode>('mode', { required: true });
defineProps<{
  sketch: ReturnType<typeof useSketchCanvas>;
  view: 'input' | 'result' | 'viewed';
  /** The switch is somewhere else, because it would cover the drawing here. */
  hideSwitch?: boolean;
}>();
defineEmits<{ edit: [] }>();
</script>

<template>
  <template v-if="view === 'input'">
    <div
      v-if="!hideSwitch"
      class="tw-pointer-events-auto tw-absolute tw-left-1/2 tw-top-3 -tw-translate-x-1/2"
    >
      <SketchModeSwitch v-model="mode" floating />
    </div>
    <SketchToolbar
      v-if="mode === 'draw'"
      class="tw-pointer-events-auto tw-absolute tw-bottom-2 tw-left-1/2 -tw-translate-x-1/2 sm:tw-bottom-auto sm:tw-left-3 sm:tw-top-1/2 sm:-tw-translate-y-1/2 sm:tw-translate-x-0"
      v-model:tool="sketch.tool.value"
      v-model:size="sketch.size.value"
      :can-undo="sketch.canUndo.value"
      :can-redo="sketch.canRedo.value"
      :has-content="sketch.hasContent.value"
      @undo="sketch.undo"
      @redo="sketch.redo"
      @clear="sketch.clear"
    />
  </template>
  <button
    v-else-if="view === 'result'"
    type="button"
    data-testid="sketch-edit"
    class="tw-pointer-events-auto tw-absolute tw-bottom-3 tw-left-1/2 tw-h-11 -tw-translate-x-1/2 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-canvas tw-px-5 tw-text-[0.8125rem] tw-font-semibold tw-text-ink-primary tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-bg-surface-2 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
    @click="$emit('edit')"
  >
    {{ mode === 'draw' ? 'Edit sketch' : 'Back to your image' }}
  </button>
</template>
