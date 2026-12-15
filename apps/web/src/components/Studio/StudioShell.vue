<script setup lang="ts">
/**
 * Compatibility wrapper over StudioFrame until every studio migrates: the default slot is the
 * composer and `result` is the stage. Panes stack below 1024px (no Create / Library switch), as
 * these screens were laid out before the switch existed.
 */
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import type { StudioAccent as FrameAccent } from '@/components/Studio/studioFrameTokens';

export type StudioAccent = FrameAccent;

defineProps<{ studio: StudioAccent }>();
</script>

<template>
  <StudioFrame :studio="studio" :mobile-tabs="false" data-testid="studio-shell">
    <template #composer>
      <slot />
    </template>
    <template v-if="$slots.result" #stage>
      <slot name="result" />
    </template>
  </StudioFrame>
</template>
