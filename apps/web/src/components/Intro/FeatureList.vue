<script setup lang="ts">
import type { IntroSlideData } from './slides';

defineProps<{
  slides: readonly IntroSlideData[];
  activeIndex: number;
}>();

defineEmits<{ select: [index: number] }>();

function startsSoonSection(slides: readonly IntroSlideData[], index: number) {
  return Boolean(slides[index]?.soon) && !slides[index - 1]?.soon;
}
</script>

<template>
  <ol
    data-testid="intro-feature-list"
    aria-label="Features"
    class="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-px tw-p-0"
  >
    <template v-for="(slide, index) in slides" :key="slide.id">
      <li
        v-if="startsSoonSection(slides, index)"
        data-testid="intro-feature-soon-label"
        role="presentation"
        class="feature-soon-label tw-col-span-2 tw-m-0 tw-mt-1.5 tw-border-t tw-border-hairline tw-px-2.5 tw-pb-0.5 tw-pt-1.5 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
      >
        Coming soon
      </li>
      <li :data-soon="slide.soon ? 'true' : undefined" :class="slide.soon ? '' : 'tw-col-span-2'">
        <button
          type="button"
          :data-testid="`intro-feature-${index + 1}`"
          :aria-current="index === activeIndex ? 'true' : undefined"
          class="tw-flex tw-w-full tw-items-center tw-gap-2.5 tw-rounded-md tw-border-0 tw-text-left tw-text-body-sm tw-transition-colors tw-duration-fast focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none"
          :class="[
            slide.soon ? 'tw-h-6 tw-px-2 tw-py-0' : 'tw-h-6 tw-px-2.5 tw-py-0',
            index === activeIndex
              ? 'tw-bg-accent-subtle tw-font-semibold tw-text-accent'
              : 'tw-bg-transparent tw-text-ink-muted hover:tw-bg-surface-2 hover:tw-text-ink',
          ]"
          @click="$emit('select', index)"
        >
          <span
            v-if="!slide.soon"
            class="tw-w-4 tw-shrink-0 tw-text-caption tw-tabular-nums"
            aria-hidden="true"
            >{{ index + 1 }}</span
          >
          <span class="tw-min-w-0 tw-flex-1 tw-truncate">{{ slide.title }}</span>
          <span v-if="slide.soon" class="tw-sr-only">, coming soon</span>
        </button>
      </li>
    </template>
  </ol>
</template>

<style scoped lang="scss">
.feature-soon-label {
  html:not(.tw-dark) & {
    color: rgb(var(--tw-ink));
  }
}
</style>
