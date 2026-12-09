<script setup lang="ts">
import ImagePlaceholder from '@/components/primitives/ImagePlaceholder.vue';
import { useImageStatus } from '@/composables/useImageStatus';

const props = withDefaults(
  defineProps<{
    src: string | null | undefined;
    alt: string;
    fit?: 'cover' | 'contain';
    loading?: 'lazy' | 'eager';
    /** Extra classes for the <img> itself (e.g. a hover zoom). */
    imgClass?: string | string[] | Record<string, boolean>;
    placeholderLabel?: string;
    /** Thumbnails inside buttons opt out so a click-drag doesn't pick up the image. */
    draggable?: boolean;
  }>(),
  {
    fit: 'cover',
    loading: 'lazy',
    imgClass: undefined,
    placeholderLabel: undefined,
    draggable: true,
  },
);

const { status, onLoad, onError } = useImageStatus(() => props.src);
</script>

<template>
  <div class="safe-image" :data-image-state="status">
    <!--
      Fills the parent's box (the parent owns the aspect ratio), so loading, loaded and failed
      states all occupy the same footprint: no layout shift, and a broken <img> (with its alt
      text) is never left in the layout.
    -->
    <img
      v-if="status !== 'error'"
      :key="src ?? ''"
      :src="src ?? ''"
      :alt="alt"
      :loading="loading"
      decoding="async"
      :draggable="draggable"
      class="safe-image__img"
      :class="[`safe-image__img--${fit}`, imgClass]"
      @load="onLoad"
      @error="onError"
    />
    <ImagePlaceholder v-else :label="placeholderLabel" />
  </div>
</template>

<style scoped lang="scss">
.safe-image {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: rgb(var(--tw-surface-2));
}

.safe-image__img {
  display: block;
  width: 100%;
  height: 100%;
  /* Hidden (not removed) while loading so lazy images still fetch; fades in like a print set down. */
  opacity: 0;
  /* Listed with transform so a caller's hover zoom (imgClass) keeps easing. */
  transition:
    opacity 350ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 350ms cubic-bezier(0.16, 1, 0.3, 1);
}

.safe-image__img--cover {
  object-fit: cover;
}

.safe-image__img--contain {
  object-fit: contain;
}

.safe-image[data-image-state='loaded'] .safe-image__img {
  opacity: 1;
}

/* Transparent results sit on the parent's checkerboard, not on the loading tone. */
.safe-image[data-image-state='loaded'] {
  background: transparent;
}

@media (prefers-reduced-motion: reduce) {
  .safe-image__img {
    transition: none;
  }
}
</style>
