<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { computed, onBeforeUnmount } from 'vue';

import { useGenerateStore } from '@/stores/generate';
import { useUserStore } from '@/stores/user';

import { useCreationsFeed } from '@/composables/useCreationsFeed';

import UnsavedResultNotice from '@/components/Dashboard/Canvas/UnsavedResultNotice.vue';
import StarterPromptsGrid from '@/components/Dashboard/Canvas/StarterPromptsGrid.vue';
import ToolFeedEmpty from '@/components/Dashboard/Canvas/ToolFeedEmpty.vue';
import UserGenerationsGrid from '@/components/Dashboard/Feed/UserGenerationsGrid.vue';

const generateStore = useGenerateStore();
const userStore = useUserStore();
const { unsavedResult, showUnsavedNotice } = storeToRefs(generateStore);
const { isReady: isUserReady } = storeToRefs(userStore);
const { transformFeature, feedHistory, isPending } = useCreationsFeed();

// Starter prompts are text-to-image ideas; image tools always show their own feed.
// Wait for user history sync first, otherwise the starter grid flashes for users with generations.
const showStarterPrompts = computed(
  () =>
    isUserReady.value && !transformFeature.value && !isPending.value && !feedHistory.value.length,
);

// A tool with nothing yet still shows its feed (for the pending card and errors), plus a hint.
const showToolHint = computed(
  () => isUserReady.value && !isPending.value && !feedHistory.value.length,
);

// The notice lasts until dismissed or the user navigates away from the canvas.
onBeforeUnmount(generateStore.dismissUnsavedNotice);
</script>

<template>
  <div data-testid="result-canvas" class="result-canvas tw-w-full tw-bg-canvas">
    <UnsavedResultNotice
      v-if="showUnsavedNotice && unsavedResult"
      :result="unsavedResult"
      @dismiss="generateStore.dismissUnsavedNotice"
    />
    <div
      v-if="!isUserReady"
      data-testid="result-canvas-loading"
      aria-busy="true"
      aria-label="Loading your creations"
      class="tw-px-4 tw-pb-12 tw-pt-6 sm:tw-px-6"
    >
      <div class="tw-mb-6 tw-flex tw-items-baseline tw-gap-2.5">
        <div class="tw-h-6 tw-w-36 tw-animate-pulse tw-rounded tw-bg-surface-2" />
        <div class="tw-h-5 tw-w-8 tw-animate-pulse tw-rounded-full tw-bg-surface-2" />
      </div>
      <div class="tw-flex tw-flex-col tw-gap-8">
        <div class="tw-flex tw-flex-col tw-gap-3">
          <div class="tw-h-4 tw-w-2/3 tw-max-w-md tw-animate-pulse tw-rounded tw-bg-surface-2" />
          <div class="tw-grid tw-grid-cols-2 tw-gap-3 sm:tw-grid-cols-3">
            <div
              v-for="n in 3"
              :key="n"
              class="tw-aspect-[4/3] tw-animate-pulse tw-rounded-card tw-bg-surface-2"
            />
          </div>
        </div>
      </div>
    </div>
    <StarterPromptsGrid v-else-if="showStarterPrompts" />
    <template v-else>
      <UserGenerationsGrid />
      <Transition name="tool-feed-empty">
        <ToolFeedEmpty v-if="transformFeature && showToolHint" :feature="transformFeature" />
      </Transition>
    </template>
  </div>
</template>

<style scoped lang="scss">
.result-canvas {
  position: relative;
}

/* With the tool example below, the empty grid is only a header: match the starter grid's rhythm. */
.result-canvas :deep(.creations-grid:has(+ .tool-feed-empty)) {
  padding-bottom: 0;

  > header {
    margin-bottom: 1.25rem;
  }
}
</style>
