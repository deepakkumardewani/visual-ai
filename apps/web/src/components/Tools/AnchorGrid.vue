<script setup lang="ts">
/** Nine-point position picker: one tab stop, arrow keys move the choice (M17). */
import { nextTick, ref } from 'vue';

import { IMAGE_WATERMARK_POSITIONS, type ImageWatermarkPosition } from '@visual-ai/shared';

import { positionAfterKey, positionLabel } from './watermarkGeometry';

withDefaults(defineProps<{ size?: 'sm' | 'lg'; label?: string }>(), {
  size: 'sm',
  label: 'Watermark position',
});

const position = defineModel<ImageWatermarkPosition>({ required: true });
const root = ref<HTMLElement | null>(null);

async function onKeydown(event: KeyboardEvent) {
  const next = positionAfterKey(position.value, event.key);
  if (!next) return;
  event.preventDefault();
  position.value = next;
  await nextTick();
  root.value?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
}
</script>

<template>
  <div
    ref="root"
    role="radiogroup"
    :aria-label="label"
    class="tw-inline-grid tw-grid-cols-3 tw-rounded-xl tw-border tw-border-solid tw-border-hairline tw-p-1"
    :class="size === 'lg' ? 'tw-gap-1' : ''"
    @keydown="onKeydown"
  >
    <button
      v-for="option in IMAGE_WATERMARK_POSITIONS"
      :key="option"
      type="button"
      role="radio"
      :aria-checked="position === option"
      :aria-label="positionLabel(option)"
      :tabindex="position === option ? 0 : -1"
      :data-testid="`watermark-position-${option}`"
      class="tw-group/anchor tw-grid tw-place-items-center tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-bg-surface-2 active:tw-scale-90 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent aria-checked:tw-bg-accent/15 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
      :class="size === 'lg' ? 'tw-h-12 tw-w-12' : 'tw-h-6 tw-w-6'"
      @click="position = option"
    >
      <span
        aria-hidden="true"
        class="tw-rounded-full tw-bg-ink-faint tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo group-aria-checked/anchor:tw-scale-[1.4] group-aria-checked/anchor:tw-bg-accent motion-reduce:tw-transition-none"
        :class="size === 'lg' ? 'tw-h-2.5 tw-w-2.5' : 'tw-h-1.5 tw-w-1.5'"
      />
    </button>
  </div>
</template>
