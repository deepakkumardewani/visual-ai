<script setup lang="ts">
import { useImageGenerate } from '@/composables/useImageGenerate';

import FeatureCta from '@/components/Dashboard/FeatureCta.vue';

withDefaults(
  defineProps<{
    testId?: string;
    creditsTestId?: string;
  }>(),
  { testId: 'generate-cta', creditsTestId: 'generate-cta-credits' },
);

const { isLoading, isPremium, creditCost, isLowCredits, isDisabled, generateImage } =
  useImageGenerate();
</script>

<template>
  <div data-testid="generate-cta-wrap" class="tw-inline-flex tw-items-center tw-gap-1">
    <FeatureCta
      label="Generate"
      busy-label="Generating…"
      :test-id="testId"
      :credits-test-id="creditsTestId"
      :cost="creditCost"
      :loading="isLoading"
      :disabled="isDisabled"
      :premium="isPremium"
      :low-credits="isLowCredits"
      :aria-label="isLowCredits ? 'Not enough credits to generate' : 'Generate image'"
      @click="generateImage"
    />
  </div>
</template>

<style scoped>
/* Touch target: 44px below the md breakpoint (768px). */
@media (max-width: 767.98px) {
  [data-testid='generate-cta-wrap'] :deep(button) {
    min-height: 44px;
  }
}
</style>
