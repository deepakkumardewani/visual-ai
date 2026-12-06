<script setup lang="ts">
import { computed } from 'vue';

import { FeatureType } from '@/types';

import type { TransformFeature } from '@/utils/transformFeatures';

const props = defineProps<{ feature: TransformFeature }>();

/** What each tool does to an upload, so an empty feed still teaches the next step. */
const TOOL_HINTS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: 'Upload a photo to sharpen and enlarge it.',
  [FeatureType.COLORIZE]: 'Upload a black-and-white photo to bring it into color.',
  [FeatureType.REMOVE_BG]: 'Upload a photo to cut out the subject on a transparent background.',
  [FeatureType.REVIVE]: 'Upload an old or damaged photo to restore it.',
};

const hint = computed(() => TOOL_HINTS[props.feature]);
</script>

<template>
  <div data-testid="tool-feed-empty" class="tool-feed-empty">
    <p class="tw-text-sm tw-text-ink">{{ hint }}</p>
    <p class="tw-mt-1 tw-text-sm tw-text-ink-muted">Your results will appear here.</p>
  </div>
</template>

<style scoped>
/* Lines up with the "Your creations" heading above it (the feed's 2.5rem inset) */
.tool-feed-empty {
  max-width: calc(65ch + 5rem);
  padding: 0 2.5rem 3rem;
}
</style>
