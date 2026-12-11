<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import { computed, nextTick, ref, watch } from 'vue';

import { FeatureType } from '@/types';

import { ACCEPTED_IMAGE_ACCEPT } from '@/composables/useImageDrop';
import { useOpenMobileSettings } from '@/composables/useMobileSettings';
import { useToolSourceImage } from '@/composables/useToolSourceImage';

import BeforeAfter from '@/components/Landing/BeforeAfter.vue';

import { sourceSamples } from '@/utils/featureSamples';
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

/** The sidebar button that runs each tool, named so the staged notice points at the real control. */
const TOOL_ACTIONS: Record<TransformFeature, string> = {
  [FeatureType.UPSCALE]: 'Upscale',
  [FeatureType.COLORIZE]: 'Colorize',
  [FeatureType.REMOVE_BG]: 'Remove background',
  [FeatureType.REVIVE]: 'Revive',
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
const action = computed(() => TOOL_ACTIONS[props.feature]);
const samples = computed(() => sourceSamples(props.feature));

const fileInput = ref<HTMLInputElement | null>(null);
const {
  isDragging,
  errorMsg,
  loadingSample,
  stagedName,
  stagedSampleSrc,
  stagedPreviewUrl,
  handleDragOver,
  handleDragLeave,
  handleDrop,
  handleFileInput,
  stageSample,
} = useToolSourceImage();

const openMobileSettings = useOpenMobileSettings();
const readyNotice = ref<HTMLElement | null>(null);

// On a short viewport the notice sits below the fold; bring it into view so the next step is seen.
watch(stagedName, async (name) => {
  if (!name) return;
  await nextTick();
  readyNotice.value?.scrollIntoView({
    block: 'nearest',
    behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
  });
});
</script>

<template>
  <section
    data-testid="tool-feed-empty"
    class="tool-feed-empty"
    :aria-label="`${heading}. ${hint}`"
  >
    <h3 class="tw-font-display tw-text-xl tw-text-ink">{{ heading }}</h3>
    <p class="tw-mt-1.5 tw-text-sm tw-text-ink-muted">{{ hint }}</p>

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
      <span aria-hidden="true">&harr;</span> Drag the handle to compare
    </p>

    <div
      class="tool-feed-empty__drop"
      :class="{
        'tool-feed-empty__drop--active': isDragging,
        'tool-feed-empty__drop--error': !!errorMsg,
      }"
      data-testid="tool-feed-empty-drop"
      @dragover="handleDragOver"
      @dragleave="handleDragLeave"
      @drop="handleDrop"
    >
      <input
        ref="fileInput"
        type="file"
        :accept="ACCEPTED_IMAGE_ACCEPT"
        class="tw-sr-only"
        tabindex="-1"
        aria-label="Choose a photo to upload"
        data-testid="tool-feed-empty-input"
        @change="handleFileInput"
      />

      <div class="tool-feed-empty__upload">
        <button
          type="button"
          class="tool-feed-empty__cta"
          :class="
            stagedName ? 'tool-feed-empty__cta--secondary' : 'tw-bg-accent hover:tw-bg-accent-hover'
          "
          data-testid="tool-feed-empty-upload"
          @click="fileInput?.click()"
        >
          <font-awesome-icon icon="upload" class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
          {{ stagedName ? 'Choose another' : 'Upload a photo' }}
        </button>
        <span class="tool-feed-empty__note">or drop one here. Up to 5MB.</span>
      </div>

      <div
        v-if="samples.length"
        class="tool-feed-empty__samples"
        role="group"
        aria-label="Try a sample"
        data-testid="tool-feed-empty-samples"
      >
        <span class="tool-feed-empty__samples-label" aria-hidden="true">Try a sample</span>
        <ul class="tool-feed-empty__thumbs">
          <li v-for="sample in samples" :key="sample.src">
            <button
              type="button"
              class="tool-feed-empty__thumb"
              :class="{
                'tool-feed-empty__thumb--loading': loadingSample === sample.src,
                'tool-feed-empty__thumb--selected': stagedSampleSrc === sample.src,
              }"
              :aria-pressed="stagedSampleSrc === sample.src"
              :aria-label="`Try sample: ${sample.label}`"
              :aria-busy="loadingSample === sample.src"
              data-testid="tool-feed-empty-sample"
              @click="stageSample(sample.src)"
            >
              <img :src="sample.src" :alt="sample.label" loading="lazy" decoding="async" />
              <span class="tool-feed-empty__check" aria-hidden="true">
                <font-awesome-icon icon="check" class="tw-h-2.5 tw-w-2.5" />
              </span>
            </button>
          </li>
        </ul>
      </div>
    </div>

    <p v-if="errorMsg" class="tool-feed-empty__msg tool-feed-empty__msg--error" role="alert">
      <font-awesome-icon icon="circle-exclamation" class="tw-h-3.5 tw-w-3.5" aria-hidden="true" />
      {{ errorMsg }}
    </p>
    <div v-else-if="stagedName" ref="readyNotice" class="tool-feed-empty__ready" role="status">
      <img :src="stagedPreviewUrl" alt="" class="tool-feed-empty__ready-img" />
      <p class="tool-feed-empty__ready-text">
        <strong>Photo added.</strong>
        <span class="tool-feed-empty__ready-sidebar"
          >Press {{ action }} in the sidebar to run it.</span
        >
        <span class="tool-feed-empty__ready-mobile">Open Settings, then press {{ action }}.</span>
      </p>
      <button
        v-if="openMobileSettings"
        type="button"
        class="tool-feed-empty__ready-btn"
        data-testid="tool-feed-empty-open-settings"
        @click="openMobileSettings()"
      >
        Open settings
      </button>
    </div>
  </section>
</template>

<style scoped lang="scss">
@use '../../checkerboard';

.tool-feed-empty {
  max-width: 40rem;
  margin-inline: auto;
  padding: 1.5rem 1rem 3rem;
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
  margin-inline: auto;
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

.tool-feed-empty__drop {
  margin-top: 1rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 1.5rem;
  padding: 1rem 1.25rem;
  border: 1px dashed rgb(var(--tw-ink-primary) / 0.28);
  border-radius: 12px;
  background: rgb(var(--tw-ink-primary) / 0.03);
  transition:
    border-color 200ms ease,
    background-color 200ms ease;
}

.tool-feed-empty__drop--active {
  border-color: rgb(var(--tw-accent));
  background: rgb(var(--tw-accent) / 0.1);
}

.tool-feed-empty__drop--error {
  border-color: rgb(var(--tw-danger) / 0.7);
  background: rgb(var(--tw-danger) / 0.06);
}

.tool-feed-empty__upload {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}

.tool-feed-empty__cta {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  height: 2.5rem;
  padding: 0 1.1rem;
  border: 0;
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  color: rgb(var(--tw-canvas));
  cursor: pointer;
  transition:
    transform 150ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 150ms ease;

  /* Dark ink on copper keeps contrast in the light theme. */
  html:not(.tw-dark) & {
    color: rgb(var(--tw-ink-primary));
  }

  &:hover {
    transform: translateY(-1px);
  }

  &:active {
    transform: translateY(0) scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 3px;
  }
}

.tool-feed-empty__cta--secondary {
  color: rgb(var(--tw-ink-primary));
  background: rgb(var(--tw-ink-primary) / 0.08);
  box-shadow: inset 0 0 0 1px rgb(var(--tw-ink-primary) / 0.2);

  /* Overrides the light-theme copper-ink rule above for the same colour. */
  html:not(.tw-dark) & {
    color: rgb(var(--tw-ink-primary));
  }
}

.tool-feed-empty__note {
  font-size: 0.75rem;
  color: rgb(var(--tw-ink-primary) / 0.65);
}

.tool-feed-empty__samples {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.tool-feed-empty__samples-label {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgb(var(--tw-ink-primary) / 0.65);
}

.tool-feed-empty__thumbs {
  display: flex;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tool-feed-empty__thumb {
  display: block;
  width: 3.25rem;
  height: 3.25rem;
  padding: 0;
  overflow: hidden;
  border: 1px solid rgb(var(--tw-ink-primary) / 0.2);
  border-radius: 8px;
  background: rgb(var(--tw-ink-primary) / 0.06);
  cursor: pointer;
  transition:
    transform 150ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 150ms ease;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &:hover {
    transform: translateY(-2px) scale(1.04);
  }

  &:active {
    transform: scale(0.95);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

.tool-feed-empty__thumb {
  position: relative;
  overflow: visible;

  img {
    border-radius: 7px;
  }
}

.tool-feed-empty__check {
  position: absolute;
  top: -0.35rem;
  right: -0.35rem;
  display: grid;
  place-items: center;
  width: 1.1rem;
  height: 1.1rem;
  border-radius: 9999px;
  color: rgb(var(--tw-canvas));
  background: rgb(var(--tw-accent));
  opacity: 0;
  transform: scale(0.5);
  transition:
    transform 250ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 250ms ease;
}

.tool-feed-empty__thumb--selected {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 2px;

  .tool-feed-empty__check {
    opacity: 1;
    transform: scale(1);
  }
}

.tool-feed-empty__ready {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.75rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid rgb(var(--tw-accent) / 0.5);
  border-radius: 12px;
  background: rgb(var(--tw-accent) / 0.08);
  animation: tool-feed-empty-in 300ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.tool-feed-empty__ready-img {
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 8px;
  object-fit: cover;
}

.tool-feed-empty__ready-text {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 0.8125rem;
  color: rgb(var(--tw-ink-primary) / 0.8);

  strong {
    color: rgb(var(--tw-ink-primary));
  }
}

.tool-feed-empty__ready-mobile,
.tool-feed-empty__ready-btn {
  display: none;
}

.tool-feed-empty__ready-btn {
  flex: none;
  min-height: 2.75rem;
  padding: 0 0.9rem;
  border: 0;
  border-radius: 8px;
  font-size: 0.8125rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-primary));
  background: rgb(var(--tw-ink-primary) / 0.1);
  cursor: pointer;
  transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1);

  &:active {
    transform: scale(0.97);
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
}

@media (max-width: 639px) {
  .tool-feed-empty__ready-sidebar {
    display: none;
  }

  .tool-feed-empty__ready-mobile {
    display: inline;
  }

  .tool-feed-empty__ready-btn {
    display: inline-flex;
    align-items: center;
  }
}

.tool-feed-empty__thumb--loading {
  opacity: 0.5;
}

.tool-feed-empty__msg {
  margin-top: 0.75rem;
  font-size: 0.8125rem;
  color: rgb(var(--tw-ink-primary) / 0.8);
  animation: tool-feed-empty-in 240ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

.tool-feed-empty__msg--error {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 500;
  color: rgb(var(--tw-danger));
}

@media (min-width: 640px) {
  .tool-feed-empty {
    padding-inline: 2.5rem;
  }
}

/* Lift the demo to hero scale on wide canvases; 52rem keeps a 1280x800 screen scroll-free. */
@media (min-width: 1280px) {
  .tool-feed-empty {
    max-width: 52rem;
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
  .tool-feed-empty,
  .tool-feed-empty__msg,
  .tool-feed-empty__ready {
    animation: none;
  }

  .tool-feed-empty__check,
  .tool-feed-empty__ready-btn {
    transition: none;
  }

  .tool-feed-empty__drop {
    transition: none;
  }

  .tool-feed-empty__cta,
  .tool-feed-empty__thumb {
    transition: none;

    &:hover,
    &:active {
      transform: none;
    }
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
