<script setup lang="ts">
import { computed } from 'vue';

import StudioFrame from '@/components/Studio/StudioFrame.vue';
import type { StudioAccent } from '@/components/Studio/studioFrameTokens';

import { APP_SURFACE } from '@/utils/dashboardRoutes';

const POSTER_WIDTH = 960;
const POSTER_HEIGHT = 600;

const props = defineProps<{
  studio: StudioAccent;
  label: string;
  /** One line of value copy for the upcoming tool. */
  tagline: string;
  /** Static editorial still shown beside the copy. */
  poster: string;
}>();

const heading = computed(() => `${props.label} is coming soon`);
</script>

<template>
  <!-- Panes stack below 1024px: there is nothing to switch between on this page. -->
  <StudioFrame :studio="studio" :mobile-tabs="false" data-testid="studio-shell">
    <template #composer>
      <div
        data-testid="studio-placeholder"
        class="placeholder-in tw-flex tw-flex-col tw-items-start tw-gap-4 tw-border-l-2 tw-border-studio-accent tw-py-2 tw-pl-5"
      >
        <p
          class="tw-m-0 tw-rounded-full tw-border tw-border-accent/40 tw-px-3 tw-py-1 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
        >
          Coming soon
        </p>
        <h1 class="tw-m-0 tw-font-display tw-text-display-md tw-text-ink-primary">
          {{ heading }}
        </h1>
        <p class="tw-m-0 tw-max-w-prose tw-text-body-base tw-text-ink-primary">
          {{ tagline }}
        </p>
        <p class="tw-m-0 tw-max-w-prose tw-text-body-base tw-text-ink-muted">
          We are still building this part of the studio. Nothing here costs credits yet, and your
          image tools keep working as usual.
        </p>
        <router-link
          :to="{ name: APP_SURFACE.CREATE }"
          data-testid="studio-placeholder-back"
          class="tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-chip tw-border tw-border-border tw-bg-surface-2 tw-px-4 tw-text-sm tw-font-medium tw-text-ink-primary tw-transition-[background-color,transform] tw-duration-fast hover:tw-bg-surface-3 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
        >
          Back to Image
        </router-link>
      </div>
    </template>

    <template #stage>
      <img
        :src="poster"
        :width="POSTER_WIDTH"
        :height="POSTER_HEIGHT"
        :alt="`Illustration for ${label}, coming soon`"
        data-testid="studio-placeholder-poster"
        class="poster-in tw-h-auto tw-w-full tw-rounded-2xl tw-border tw-border-hairline tw-bg-surface-2"
      />
    </template>
  </StudioFrame>
</template>

<style scoped lang="scss">
.placeholder-in,
.poster-in {
  animation: placeholder-rise 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.poster-in {
  animation-delay: 80ms;
}

@keyframes placeholder-rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .placeholder-in,
  .poster-in {
    animation: none;
  }
}
</style>
