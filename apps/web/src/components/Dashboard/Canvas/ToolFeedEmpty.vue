<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import { computed } from 'vue';

import { FeatureType } from '@/types';

import BeforeAfter from '@/components/Landing/BeforeAfter.vue';

import { TOOL_EMPTY_EXAMPLES } from '@/utils/toolEmptyExamples';
import type { TransformFeature } from '@/utils/transformFeatures';

const props = defineProps<{ feature: TransformFeature }>();

/** What each tool does to an upload, so an empty feed still teaches the next step. */
const TOOL_HINTS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: 'Upload a photo to sharpen and enlarge it.',
  [FeatureType.COLORIZE]: 'Upload a black-and-white photo to bring it into color.',
  [FeatureType.REMOVE_BG]: 'Upload a photo to cut out the subject on a transparent background.',
  [FeatureType.REVIVE]: 'Upload an old or damaged photo to restore it.',
};

const TOOL_HEADINGS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: 'See what the upscaler does',
  [FeatureType.COLORIZE]: 'See old photos come to life',
  [FeatureType.REMOVE_BG]: 'See a clean cutout in seconds',
  [FeatureType.REVIVE]: 'See a damaged photo restored',
};

/** Reserved frame ratios (width / height) matching each example pair, so nothing shifts on load. */
const FRAME_RATIOS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: '16 / 9',
  [FeatureType.COLORIZE]: '3 / 2',
  [FeatureType.REMOVE_BG]: '4 / 5',
  [FeatureType.REVIVE]: '16 / 9',
};

const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

const hint = computed(() => TOOL_HINTS[props.feature]);
const heading = computed(() => TOOL_HEADINGS[props.feature]);
const example = computed(() => TOOL_EMPTY_EXAMPLES[props.feature]);
const frameStyle = computed(() => ({ aspectRatio: FRAME_RATIOS[props.feature] }));
const isCutout = computed(() => props.feature === FeatureType.REMOVE_BG);
</script>

<template>
  <section
    data-testid="tool-feed-empty"
    class="tool-feed-empty"
    :aria-label="`${heading}. ${hint}`"
  >
    <h3 class="tw-font-display tw-text-lg tw-text-ink">{{ heading }}</h3>
    <p class="tw-mt-2 tw-text-sm tw-text-ink">{{ hint }}</p>

    <div
      class="tool-feed-empty__frame"
      :class="{
        'tool-feed-empty__frame--cutout': isCutout,
        'tool-feed-empty__frame--portrait': isCutout,
      }"
      :style="frameStyle"
    >
      <div
        v-if="prefersReducedMotion"
        data-testid="tool-feed-empty-static"
        class="tool-feed-empty__static"
        role="img"
        :aria-label="example.caption"
      >
        <figure
          v-for="side in ['before', 'after'] as const"
          :key="side"
          class="tool-feed-empty__half"
        >
          <img :src="example[side]" alt="" decoding="async" />
          <figcaption class="tool-feed-empty__tag">
            {{ side === 'before' ? example.beforeLabel : example.afterLabel }}
          </figcaption>
        </figure>
      </div>
      <BeforeAfter
        v-else
        fill
        :before="example.before"
        :after="example.after"
        :before-label="example.beforeLabel"
        :after-label="example.afterLabel"
        loading="eager"
      />
    </div>

    <p
      v-if="!prefersReducedMotion"
      class="tool-feed-empty__drag"
      data-testid="tool-feed-empty-drag"
    >
      <span aria-hidden="true">&harr;</span> Drag the handle to compare. {{ example.caption }}.
    </p>
    <p v-else class="tool-feed-empty__drag">{{ example.caption }}.</p>

    <ol class="tool-feed-empty__steps" data-testid="tool-feed-empty-steps">
      <li v-for="(step, index) in example.steps" :key="step" class="tool-feed-empty__step">
        <span class="tool-feed-empty__num" aria-hidden="true">{{ index + 1 }}</span>
        <span class="tw-text-sm tw-text-ink">{{ step }}</span>
      </li>
    </ol>

    <p class="tw-mt-4 tw-text-sm tw-text-ink-muted">Your results will appear here.</p>
  </section>
</template>

<style scoped lang="scss">
@use '../../checkerboard';

/* Lines up with the "Your creations" heading above it (the feed's 2.5rem inset) */
.tool-feed-empty {
  max-width: calc(40rem + 5rem);
  padding: 0 2.5rem 3rem;
  animation: tool-feed-empty-in 320ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.tool-feed-empty__frame {
  position: relative;
  width: 100%;
  margin-top: 1.25rem;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid rgb(var(--tw-ink-primary) / 0.12);
  background: rgb(var(--tw-ink-primary) / 0.06);
}

.tool-feed-empty__frame--portrait {
  max-width: 20rem;
}

/* Same token pair as the static tag below, so both modes read in either theme. */
.tool-feed-empty__frame :deep(.ba__tag--before) {
  color: rgb(var(--tw-ink-primary));
  background: rgb(var(--tw-canvas) / 0.78);
}

/* Transparent cutouts need a checkerboard behind them, not the slider's dark tone. */
.tool-feed-empty__frame--cutout :deep(.ba) {
  @include checkerboard.checkerboard;
}

.tool-feed-empty__static {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  position: absolute;
  inset: 0;
}

.tool-feed-empty__half {
  position: relative;
  margin: 0;
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.tool-feed-empty__frame--cutout .tool-feed-empty__half:last-child {
  @include checkerboard.checkerboard;
}

.tool-feed-empty__tag {
  position: absolute;
  left: 0.5rem;
  bottom: 0.5rem;
  padding: 0.2rem 0.55rem;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-primary));
  background: rgb(var(--tw-canvas) / 0.78);
  border-radius: 9999px;
}

.tool-feed-empty__drag {
  margin-top: 0.6rem;
  font-size: 0.8125rem;
  color: rgb(var(--tw-ink-primary) / 0.65);
}

.tool-feed-empty__steps {
  display: flex;
  gap: 0.75rem 0;
  margin: 1.25rem 0 0;
  padding: 0;
  list-style: none;
}

/* Hairline dividers read as instructions, not buttons. */
.tool-feed-empty__step {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0 1rem;

  &:first-child {
    padding-left: 0;
  }

  & + & {
    border-left: 1px solid rgb(var(--tw-ink-primary) / 0.14);
  }
}

.tool-feed-empty__num {
  flex: none;
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  color: rgb(var(--tw-canvas));
  background: rgb(var(--tw-accent));
  border-radius: 9999px;

  html:not(.tw-dark) & {
    color: rgb(var(--tw-ink-primary));
  }
}

@media (max-width: 639px) {
  .tool-feed-empty__steps {
    flex-direction: column;
    gap: 0.6rem;
  }

  .tool-feed-empty__step {
    padding: 0;

    & + & {
      border-left: none;
    }
  }
}

/* Out-of-flow leave so the pending card's arrival never shifts the layout. */
.tool-feed-empty-leave-active {
  position: absolute;
  left: 0;
  right: 0;
  animation: none;
  transition:
    opacity 200ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.tool-feed-empty-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@keyframes tool-feed-empty-in {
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
  .tool-feed-empty {
    animation: none;
  }

  .tool-feed-empty-leave-active {
    transition: opacity 150ms linear;
  }

  .tool-feed-empty-leave-to {
    transform: none;
  }
}
</style>

<style lang="scss">
/* Unscoped: the slider host sits inside BeforeAfter, and its own ring is clipped by the frame. */
.tool-feed-empty__frame:has(img-comparison-slider:focus-visible) {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 3px;
}
</style>
