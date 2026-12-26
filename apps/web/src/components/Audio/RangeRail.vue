<script setup lang="ts">
/** The drawn track, fill and thumb behind a transparent native range; the parent is the `group`. */
const PERCENT = 100;

defineProps<{ /** Position from 0 to 1. */ ratio: number }>();
</script>

<template>
  <span
    class="tw-absolute tw-inset-x-0 tw-top-1/2 tw-h-1 -tw-translate-y-1/2 tw-overflow-hidden tw-rounded-full tw-bg-surface-3"
    aria-hidden="true"
  >
    <span
      class="tw-block tw-size-full tw-origin-left tw-bg-accent tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      :style="{ transform: `scaleX(${ratio})` }"
    />
  </span>
  <!-- Full-width rail, so translateX(%) moves the thumb by a share of the track. -->
  <span
    class="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-left-2 tw-right-2 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-none"
    :style="{ transform: `translateX(${ratio * PERCENT}%)` }"
    aria-hidden="true"
  >
    <span
      class="tw-absolute tw-left-0 tw-top-1/2 tw-size-3.5 -tw-translate-x-1/2 -tw-translate-y-1/2 tw-rounded-full tw-bg-accent tw-shadow-sm tw-ring-2 tw-ring-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo group-hover:tw-scale-125 group-active:tw-scale-110 motion-reduce:tw-transition-none motion-reduce:group-hover:tw-scale-100 motion-reduce:group-active:tw-scale-100"
    />
  </span>
</template>
