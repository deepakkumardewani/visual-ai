<script setup lang="ts">
/** "Loading your library" with its clock: the whole pane's label, or a day heading's detail. */
import { LIBRARY_LOADING_LABEL } from './libraryEmpty';
</script>

<template>
  <span class="tw-inline-flex tw-items-center tw-gap-2 tw-text-ink-muted">
    <svg
      class="tw-size-4 tw-flex-none"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
    {{ LIBRARY_LOADING_LABEL }}
  </span>
</template>
