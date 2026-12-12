<script setup lang="ts">
import { useImageGenerate } from '@/composables/useImageGenerate';

import FeatureCta from '@/components/Dashboard/FeatureCta.vue';

const { isLoading, isPremium, creditCost, isLowCredits, isDisabled, generateImage } =
  useImageGenerate();
</script>

<template>
  <!-- Desktop rail only: below md the docked prompt-bar CTA is one tap away. -->
  <div class="tw-hidden md:tw-block" data-testid="generate-cta-rail-wrap">
    <FeatureCta
      label="Generate"
      busy-label="Generating…"
      test-id="generate-cta-rail"
      credits-test-id="generate-cta-rail-credits"
      full-width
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
