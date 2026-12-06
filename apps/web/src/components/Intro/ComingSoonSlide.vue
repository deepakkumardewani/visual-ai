<script setup lang="ts">
import type { IntroSlideData } from './slides';

defineProps<{
  slide: IntroSlideData;
  /** Visible slide: the poster settles in each time it becomes current. */
  playing: boolean;
}>();
</script>

<template>
  <div
    class="tw-relative tw-flex tw-h-full tw-w-full tw-items-center tw-justify-center"
    data-testid="intro-coming-soon-slide"
  >
    <img
      :src="slide.poster"
      :alt="slide.alt"
      :width="slide.width"
      :height="slide.height"
      class="coming-soon-poster tw-h-full tw-w-full tw-object-contain"
      :class="{ 'coming-soon-poster--in': playing }"
    />
    <span
      class="coming-soon-chip tw-absolute tw-left-4 tw-top-4 tw-rounded-full tw-border tw-border-accent/40 tw-px-3 tw-py-1 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted tw-backdrop-blur"
      data-testid="intro-coming-soon-chip"
      aria-hidden="true"
    >
      Soon
    </span>
  </div>
</template>

<style scoped lang="scss">
.coming-soon-chip {
  html:not(.tw-dark) & {
    color: rgb(var(--tw-ink));
    background-color: rgb(var(--tw-canvas) / 0.8);
  }
}

.coming-soon-poster--in {
  animation: coming-soon-settle 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes coming-soon-settle {
  from {
    opacity: 0;
    transform: scale(1.03);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .coming-soon-poster--in {
    animation: none;
  }
}
</style>
