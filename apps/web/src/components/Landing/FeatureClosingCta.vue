<script setup lang="ts">
import { inject } from 'vue';

import LandingButton from '@/components/Landing/LandingButton.vue';
import { REVEAL_SCROLLER_KEY } from '@/directives/reveal';

defineProps<{
  ctaLabel: string;
  createPath: string;
  /** e.g. "2 credits per image, free daily credits, no card". */
  costLine: string;
  /** Hero result image, shown as a faded decorative crop. */
  imageSrc: string | undefined;
}>();

const revealScroller = inject(REVEAL_SCROLLER_KEY, null);
const reveal = { delay: 0, scroller: revealScroller };

/** Every image here sits below the hero, so none is the LCP candidate. */
const BELOW_FOLD_LOADING = 'lazy';
</script>

<template>
  <section class="close" aria-labelledby="close-title">
    <div v-reveal="reveal" class="close__band">
      <img
        v-if="imageSrc"
        class="close__crop"
        :src="imageSrc"
        alt=""
        aria-hidden="true"
        :loading="BELOW_FOLD_LOADING"
        decoding="async"
      />
      <div class="close__copy">
        <h2 id="close-title" class="close__title">{{ ctaLabel }}</h2>
        <p class="close__line">{{ costLine }}</p>
        <LandingButton :to="createPath" size="lg">{{ ctaLabel }}</LandingButton>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.close {
  position: relative;
  z-index: 1;
  max-width: 80rem;
  margin: 0 auto;
  padding: clamp(2rem, 5vw, 3.5rem) 1.5rem;
}

.close__band {
  position: relative;
  overflow: hidden;
  border-radius: 1.5rem;
  background: rgb(var(--tw-surface-1));
  border: 1px solid rgb(var(--tw-hairline));
  isolation: isolate;
}

.close__crop {
  position: absolute;
  inset: 0 0 0 auto;
  z-index: -1;
  width: min(60%, 36rem);
  height: 100%;
  object-fit: cover;
  opacity: 0.38;
  mask-image: linear-gradient(to right, transparent, rgb(0 0 0 / 0.9) 70%);
  pointer-events: none;
}

.close__copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  padding: clamp(2rem, 5vw, 3.5rem);
}

.close__title {
  margin: 0;
  max-width: 20ch;
  font-family: 'Young Serif', Georgia, serif;
  font-size: clamp(1.75rem, 3.4vw, 2.6rem);
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: -0.015em;
}

.close__line {
  margin: 0 0 0.5rem;
  font-size: 1rem;
  color: rgb(var(--tw-ink-secondary));
}
</style>
