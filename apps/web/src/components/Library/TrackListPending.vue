<script setup lang="ts">
/**
 * Holds the place of a TrackList whose rows are still loading: the same column names, row height
 * and row gap, so nothing below moves when the real rows take over.
 */
import { LOADING_ROWS, loadingFadeClass } from './libraryEmpty';
import TrackListColumns from './TrackListColumns.vue';
</script>

<template>
  <div aria-hidden="true" class="tw-min-w-0" data-testid="library-pending-rows">
    <TrackListColumns />
    <div class="tw-flex tw-flex-col tw-gap-1">
      <div v-for="index in LOADING_ROWS" :key="index" class="tw-h-[4.25rem] tw-py-[0.1875rem]">
        <div
          class="tw-h-full tw-rounded-[0.875rem] tw-bg-surface-2"
          :class="loadingFadeClass(index - 1)"
        />
      </div>
    </div>
  </div>
</template>
