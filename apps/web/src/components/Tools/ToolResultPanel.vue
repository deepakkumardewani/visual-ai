<script setup lang="ts">
/** What one tool has made: the Library, filtered to the tool's feature. */
import type { MediaAssetDto } from '@visual-ai/shared';
import { computed } from 'vue';

import LibraryView from '@/components/Library/LibraryView.vue';

import { useUnsavedResultsStore } from '@/stores/unsavedResults';

import ToolOutputGrid from './ToolOutputGrid.vue';

const props = withDefaults(
  defineProps<{
    feature: MediaAssetDto['feature'];
    /** e.g. "Watermarked". */
    title: string;
    /** Shown before the first output. */
    emptyCopy: string;
    /** Where the outputs are kept, e.g. "Saved to Library under Images." */
    savedCopy: string;
    selectedId?: string;
    newId?: string;
    /** The pane leads with something else, so this list's heading steps back. */
    secondary?: boolean;
  }>(),
  { selectedId: undefined, newId: undefined, secondary: false },
);

const emit = defineEmits<{
  open: [asset: MediaAssetDto];
  reuse: [asset: MediaAssetDto];
  deleted: [asset: MediaAssetDto];
}>();

const unsavedResults = useUnsavedResultsStore();

/** "Saved to Library" would contradict the notice about a result that was not saved. */
const hasUnsaved = computed(() => unsavedResults.listFor(props.feature).length > 0);
</script>

<template>
  <div data-testid="tool-result-panel" :class="secondary && 'panel--secondary'">
    <LibraryView
      :preset="[feature]"
      :title="title"
      compact
      hide-type-tabs
      hide-controls
      @open="emit('open', $event)"
      @reuse="emit('reuse', $event)"
      @deleted="emit('deleted', $event)"
    >
      <template #empty>
        <p
          class="tw-m-0 tw-max-w-[34ch] tw-text-sm tw-text-ink-muted"
          data-testid="tool-outputs-empty"
        >
          {{ emptyCopy }}
        </p>
      </template>
      <template #visuals="{ assets, openMenu }">
        <ToolOutputGrid
          :assets="assets"
          :selected-id="selectedId"
          :new-id="newId"
          @open="emit('open', $event)"
          @more="openMenu"
        />
        <p
          v-if="!hasUnsaved"
          class="tw-m-0 -tw-mt-2 tw-flex tw-gap-2 tw-text-[0.8125rem] tw-text-ink-muted"
          data-testid="tool-outputs-saved"
        >
          <svg
            viewBox="0 0 24 24"
            class="tw-mt-0.5 tw-size-4 tw-shrink-0"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="5" width="17" height="14" rx="2" />
            <template v-if="assets[0]?.type === 'video'">
              <path d="M8 5v14M16 5v14M3.5 9.7H8M3.5 14.3H8M16 9.7h4.5M16 14.3h4.5" />
            </template>
            <template v-else>
              <circle cx="8.5" cy="9.8" r="1.5" />
              <path d="M4 16.5l4.5-4 3.5 3 3-2.5 5 4" />
            </template>
          </svg>
          {{ savedCopy }}
        </p>
      </template>
    </LibraryView>
  </div>
</template>

<style scoped>
.panel--secondary :deep(h2) {
  font-family: var(--tw-font-body, inherit);
  font-size: 0.9375rem;
  font-weight: 600;
}
</style>
