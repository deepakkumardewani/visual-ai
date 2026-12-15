<script setup lang="ts">
/**
 * Dev-only host for the real LibraryView (rows, grid, detail panel, row menu) on the real history
 * store, so e2e can exercise them before the studios embed them (Phase 3+). The bottom player is
 * the app-wide MiniPlayer already mounted by App.vue. Not registered in production builds.
 */
import LibraryView from '@/components/Library/LibraryView.vue';
</script>

<template>
  <main class="tw-mx-auto tw-w-full tw-max-w-5xl tw-px-4 tw-py-6" data-testid="library-playground">
    <LibraryView />
  </main>
</template>
