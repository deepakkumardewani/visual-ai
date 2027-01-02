<script setup lang="ts">
/** Header of the full Library page: title and total, type tabs, and the list tools. */
import type { MediaListSort } from '@visual-ai/shared';
import { ref } from 'vue';

import type { HistoryChipId } from '@/pages/utils';

import FavoritesFilter from './FavoritesFilter.vue';
import LibrarySearch from './LibrarySearch.vue';
import LibraryTabs, { type LibraryTab } from './LibraryTabs.vue';
import SortMenu from './SortMenu.vue';

defineProps<{
  title: string;
  /** Everything the user made; null while it is not known, so no wrong number shows. */
  total: number | null;
  tabs: readonly LibraryTab[];
  tab: HistoryChipId;
  panelId: string;
  idBase: string;
  searchPlaceholder: string;
  sort: MediaListSort;
  sorts: readonly MediaListSort[];
  isSelecting: boolean;
  /** Nothing listed: there is nothing to select. */
  canSelect: boolean;
}>();

const emit = defineEmits<{
  tab: [id: HistoryChipId];
  sort: [sort: MediaListSort];
  'toggle-select': [];
}>();

const search = defineModel<string>('search', { required: true });
const favoritesOnly = defineModel<boolean>('favoritesOnly', { required: true });

const heading = ref<HTMLElement | null>(null);
const searchField = ref<InstanceType<typeof LibrarySearch> | null>(null);

defineExpose({
  focusHeading: () => heading.value?.focus(),
  focusSearch: () => searchField.value?.focus(),
});
</script>

<template>
  <header class="tw-contents">
    <div
      class="tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1 tw-pb-2 tw-pt-4 md:tw-pb-2.5 md:tw-pt-6"
    >
      <h1
        ref="heading"
        tabindex="-1"
        class="tw-m-0 tw-rounded-chip tw-font-display tw-text-[1.75rem] tw-leading-tight tw-text-ink-primary focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent md:tw-text-[2.375rem]"
      >
        {{ title }}
      </h1>
      <p
        v-if="total !== null"
        class="tw-m-0 tw-text-sm tw-tabular-nums tw-text-ink-muted"
        data-testid="library-count"
      >
        {{ total.toLocaleString('en') }} {{ total === 1 ? 'thing' : 'things' }} you made
      </p>
    </div>
    <div
      class="tw-z-20 tw-flex tw-min-w-0 tw-flex-col tw-bg-canvas md:tw-sticky md:tw-top-0 xl:tw-flex-row xl:tw-items-center xl:tw-justify-between xl:tw-gap-4 xl:tw-border-0 xl:tw-border-b xl:tw-border-solid xl:tw-border-hairline"
    >
      <LibraryTabs
        class="-tw-mx-4 tw-border-0 tw-border-b tw-border-solid tw-border-hairline tw-px-2 md:tw-mx-0 md:tw-px-0 xl:tw-self-end xl:tw-border-b-0"
        :tabs="tabs"
        :selected="tab"
        :panel-id="panelId"
        :id-base="idBase"
        :show-counts="total !== null"
        @select="emit('tab', $event)"
      />
      <div class="tw-flex tw-min-w-0 tw-items-center tw-gap-1.5 tw-py-2.5 xl:tw-py-1">
        <LibrarySearch
          ref="searchField"
          v-model="search"
          class="tw-flex-1 xl:tw-w-[16.25rem] xl:tw-flex-none"
          label="Search your library"
          :placeholder="searchPlaceholder"
        />
        <FavoritesFilter v-model="favoritesOnly" />
        <SortMenu :sort="sort" :options="sorts" icon-only-on-phone @change="emit('sort', $event)" />
        <button
          type="button"
          class="tw-group/select -tw-my-0.5 tw-inline-flex tw-h-11 tw-min-w-11 tw-flex-none tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo enabled:active:tw-scale-[0.97] focus-visible:tw-outline-none disabled:tw-cursor-not-allowed disabled:tw-opacity-50 motion-reduce:tw-transition-none motion-reduce:enabled:active:tw-scale-100"
          :disabled="!canSelect && !isSelecting"
          :aria-label="isSelecting ? 'Cancel selecting' : 'Select items'"
          data-testid="library-select-toggle"
          @click="emit('toggle-select')"
        >
          <span
            class="tw-inline-flex tw-h-10 tw-items-center tw-justify-center tw-gap-2 tw-rounded-full tw-bg-canvas tw-px-3.5 tw-text-sm tw-font-semibold tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline group-enabled/select:group-hover/select:tw-ring-ink-muted group-focus-visible/select:tw-outline group-focus-visible/select:tw-outline-2 group-focus-visible/select:tw-outline-offset-2 group-focus-visible/select:tw-outline-accent"
          >
            <svg
              class="tw-size-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path v-if="isSelecting" d="M6 6l12 12M18 6 6 18" />
              <template v-else>
                <rect x="4.5" y="4.5" width="15" height="15" rx="3.5" />
                <path d="m8.5 12.2 2.4 2.4 4.6-5" />
              </template>
            </svg>
            <span class="tw-hidden md:tw-inline">{{ isSelecting ? 'Cancel' : 'Select' }}</span>
          </span>
        </button>
      </div>
    </div>
  </header>
</template>
