<script setup lang="ts">
/**
 * First-visit studio hero: a short question, one line of help, the page's composer at hero size
 * and two or three example prompts. The page renders the same composer here and in the docked
 * column, so typed text and the chosen model carry over when the first job starts.
 */
import { DOCK_SOURCE_ATTR } from '@/components/Studio/studioFrameTokens';

withDefaults(
  defineProps<{
    eyebrow: string;
    heading: string;
    lede: string;
    /** Example prompts offered under the composer. */
    tries?: readonly string[];
    /** Play the arrival once (first visit this session); revisits render still. */
    intro?: boolean;
  }>(),
  { tries: () => [], intro: false },
);

defineEmits<{ try: [prompt: string] }>();
</script>

<template>
  <div
    data-testid="studio-hero"
    class="hero tw-grid tw-flex-1 tw-place-items-center tw-bg-[radial-gradient(60%_50%_at_50%_38%,rgb(var(--tw-accent)/0.07),transparent_70%)] tw-px-4 tw-pb-10 tw-pt-7 md:tw-px-6 md:tw-pb-16 md:tw-pt-10 lg:tw-pt-[calc(1rem+var(--hero-slack)*0.32)]"
  >
    <div
      class="tw-grid tw-w-full tw-max-w-[47.5rem] tw-gap-[1.125rem] tw-text-center lg:tw-gap-[calc(0.75rem+var(--hero-slack)*0.08)]"
      :class="{ 'hero-intro': intro }"
    >
      <span class="tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-accent-text">
        {{ eyebrow }}
      </span>
      <h1
        class="tw-m-0 tw-font-display tw-text-[2rem] tw-font-normal tw-leading-[1.08] tw-tracking-[-0.015em] tw-text-ink-primary md:tw-text-[2.75rem] lg:tw-text-[calc(2rem+var(--hero-slack)*0.16)]"
      >
        {{ heading }}
      </h1>
      <p
        class="tw-m-0 tw-mx-auto tw-max-w-[33.75rem] tw-text-[1.0625rem] tw-leading-relaxed tw-text-ink"
      >
        {{ lede }}
      </p>
      <div :[DOCK_SOURCE_ATTR]="''" class="tw-min-w-0 tw-text-left">
        <slot />
      </div>
      <div
        v-if="tries.length"
        class="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2"
        data-testid="studio-hero-tries"
      >
        <span class="tw-text-[0.8125rem] tw-text-ink-muted">Try</span>
        <button
          v-for="prompt in tries"
          :key="prompt"
          type="button"
          class="tw-relative tw-isolate tw-inline-flex tw-h-[1.875rem] tw-items-center tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-px-[0.6875rem] tw-text-[0.8125rem] tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:tw-inset-x-0 after:-tw-inset-y-2 after:tw-content-[''] hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
          @click="$emit('try', prompt)"
        >
          {{ prompt }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
// Spare height above the bottom player, 0 to 4.75rem: at 1440x900 it is all there without the
// player and none with it. The heading area gives it up first, so Generate is never covered.
.hero {
  --hero-slack: clamp(
    0rem,
    100dvh - var(--app-header-h, 4rem) - var(--tw-player-offset, 0px) - 47.5rem,
    4.75rem
  );
}

@keyframes hero-arrive {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}

@keyframes hero-fade {
  from {
    opacity: 0;
  }
}

.hero-intro {
  animation: hero-arrive var(--tw-duration-slow) var(--tw-ease-out-expo) both;
}

@media (prefers-reduced-motion: reduce) {
  // 150ms mirrors MOTION_REDUCED_FADE_MS: the reduced-motion fallback is a short opacity fade.
  .hero-intro {
    animation: hero-fade 150ms var(--tw-ease-out-expo) both;
  }
}
</style>
