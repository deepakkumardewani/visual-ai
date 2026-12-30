<script setup lang="ts">
/** Column names above the full page's audio rows, on screens wide enough for the columns. */
import { TRACK_ROW_COLUMNS_CLASS } from './trackRow';
</script>

<template>
  <div
    aria-hidden="true"
    class="tw-mb-1.5 tw-hidden tw-items-center tw-border-0 tw-border-b tw-border-solid tw-border-hairline tw-pb-2.5 tw-text-[0.71875rem] tw-font-semibold tw-uppercase tw-tracking-[0.08em] tw-text-ink-muted md:tw-grid"
    :class="TRACK_ROW_COLUMNS_CLASS"
    data-testid="library-columns"
  >
    <span class="tw-col-start-3">Title</span>
    <span>Waveform</span>
    <span class="tw-text-right">Time</span>
    <span>Model</span>
    <span>Made</span>
  </div>
</template>
