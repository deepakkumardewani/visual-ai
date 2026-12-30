<script setup lang="ts">
/**
 * Every non-list state of the Library pane: quiet loading, per-tab empty with one studio action,
 * and no-results with a way out. The load error uses StudioErrorState in LibraryView.
 */
import {
  LibraryEmptyCopyId,
  LibraryEmptyState,
  EMPTY_COPY,
  LOADING_TILES,
  LOADING_ROWS,
  COMPACT_LOADING_ROWS,
  loadingFadeClass,
} from './libraryEmpty';
import { computed } from 'vue';

import CoverArt from '@/components/Audio/CoverArt.vue';

import LibraryLoadingLabel from './LibraryLoadingLabel.vue';

const props = withDefaults(
  defineProps<{
    state: LibraryEmptyState;
    tab: LibraryEmptyCopyId;
    /** Studio pane: narrower, stacked, rows only. */
    compact?: boolean;
    /** The search the list is empty for (no-results). */
    query?: string;
    /** Another tab that does match the search, offered as a hint (no-results). */
    elsewhere?: { label: string; count: number } | null;
    /** Offer "Search all types" (only where the tab bar exists). */
    canSearchAll?: boolean;
    /** What the host's search really covers, when that differs from the tab's default. */
    searchedFields?: string;
    /** The Favorites filter is on, which can be what empties the list. */
    favoritesOnly?: boolean;
  }>(),
  {
    compact: false,
    query: '',
    elsewhere: null,
    canSearchAll: false,
    searchedFields: undefined,
    favoritesOnly: false,
  },
);

defineEmits<{ 'clear-search': []; 'search-all': [] }>();

const copy = computed(() => EMPTY_COPY[props.tab]);
const isAudioTab = computed(() => copy.value.kind !== null);
const showTiles = computed(() => !props.compact && !isAudioTab.value);
const loadingRows = computed(() => (props.compact ? COMPACT_LOADING_ROWS : LOADING_ROWS));

const hasQuery = computed(() => props.query.trim().length > 0);
/** Without a search the list is empty because of the type filters, so say that instead. */
const noResultsHeading = computed(() => {
  if (hasQuery.value) return `Nothing matches “${props.query}”`;
  if (props.favoritesOnly) return `No favorite ${copy.value.noun} yet`;
  return `No ${copy.value.noun} fit these filters`;
});
const clearLabel = computed(() => {
  if (!props.favoritesOnly) return 'Clear search';
  return hasQuery.value ? 'Clear search and filter' : 'Show everything';
});

const noResultsBody = computed(() => {
  if (!hasQuery.value && props.favoritesOnly) {
    return 'Press the heart on anything you want to find again quickly.';
  }
  if (!hasQuery.value) return 'Clear the type filter to see them all again.';
  const base = `No ${copy.value.noun} have that in the ${props.searchedFields ?? copy.value.fields}.`;
  const hint = props.elsewhere;
  if (!hint) return base;
  const unit = hint.count === 1 ? 'match' : 'matches';
  return `${base} It might be in ${hint.label}, which has ${hint.count} ${unit}.`;
});

const shelf = computed(() =>
  copy.value.shelf.map((sleeve, index) => ({
    ...sleeve,
    kind: sleeve.kind ?? copy.value.kind,
    track: { id: `ghost-${props.tab}-${index}`, prompt: sleeve.title },
  })),
);

const BUTTON_MOTION =
  'tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:-tw-translate-y-px active:tw-scale-[0.97] motion-reduce:tw-transition-none motion-reduce:hover:tw-translate-y-0 motion-reduce:active:tw-scale-100';
</script>

<template>
  <div
    v-if="state === 'loading'"
    role="status"
    aria-live="polite"
    data-testid="library-loading"
    class="tw-flex tw-flex-col"
    :class="compact ? 'tw-gap-2' : 'tw-gap-3'"
  >
    <p class="tw-m-0 tw-mb-2 tw-flex tw-text-[0.8125rem]">
      <LibraryLoadingLabel />
    </p>
    <div v-if="showTiles" class="tw-mb-2 tw-grid tw-grid-cols-2 tw-gap-3 md:tw-grid-cols-5">
      <span
        v-for="index in LOADING_TILES"
        :key="`tile-${index}`"
        aria-hidden="true"
        class="tw-aspect-square tw-rounded-card tw-bg-surface-2"
        :class="[loadingFadeClass(index - 1), { 'tw-hidden md:tw-block': index > 2 }]"
      />
    </div>
    <span
      v-for="index in loadingRows"
      :key="`row-${index}`"
      aria-hidden="true"
      class="tw-block tw-h-[4.25rem] tw-rounded-[0.875rem] tw-bg-surface-2"
      :class="loadingFadeClass(index - 1)"
    />
  </div>

  <section
    v-else-if="state === 'empty'"
    data-testid="library-empty"
    :aria-label="copy.heading"
    class="tw-grid tw-items-center tw-gap-8"
    :class="
      compact
        ? 'tw-py-6'
        : 'tw-mx-auto tw-w-full tw-max-w-[61.25rem] tw-py-8 md:tw-grid-cols-2 md:tw-gap-12 md:tw-py-12'
    "
  >
    <div class="tw-flex tw-flex-col tw-items-start">
      <p
        class="tw-m-0 tw-text-[0.6875rem] tw-font-semibold tw-uppercase tw-tracking-[0.18em] tw-text-accent-text"
      >
        {{ copy.eyebrow }}
      </p>
      <h2
        class="tw-m-0 tw-mt-1.5 tw-text-balance tw-font-display tw-text-[1.875rem] tw-leading-tight tw-text-ink-primary md:tw-text-[2.125rem]"
      >
        {{ copy.heading }}
      </h2>
      <p
        class="tw-m-0 tw-mt-2.5 tw-max-w-[34ch] tw-text-[0.9375rem] tw-leading-relaxed tw-text-ink"
      >
        {{ copy.body }}
      </p>
      <RouterLink
        :to="{ name: copy.route }"
        data-testid="library-empty-action"
        class="tw-mt-6 tw-inline-flex tw-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-bg-accent tw-px-5 tw-text-[0.9375rem] tw-font-semibold tw-text-on-accent tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="BUTTON_MOTION"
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
          <template v-if="isAudioTab">
            <rect x="9" y="3.5" width="6" height="11" rx="3" />
            <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
          </template>
          <path v-else d="M12 5v14M5 12h14" />
        </svg>
        {{ copy.action }}
      </RouterLink>
    </div>

    <ul class="tw-m-0 tw-flex tw-list-none tw-flex-col tw-gap-2.5 tw-p-0" aria-hidden="true">
      <li
        v-for="(sleeve, index) in shelf"
        :key="sleeve.title"
        class="tw-flex tw-items-center tw-gap-3.5 tw-rounded-card tw-bg-canvas tw-p-2 tw-ring-1 tw-ring-inset tw-ring-hairline"
        :class="[
          ['tw-ml-0', 'tw-ml-7', 'tw-ml-14'][index],
          ['tw-opacity-100', 'tw-opacity-80', 'tw-opacity-55'][index],
        ]"
      >
        <CoverArt v-if="sleeve.kind" :track="sleeve.track" :kind="sleeve.kind" size="player" />
        <span
          v-else
          class="tw-grid tw-size-12 tw-flex-none tw-place-items-center tw-rounded-chip tw-bg-surface-2 tw-text-ink-faint"
        >
          <svg
            class="tw-size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linejoin="round"
          >
            <rect x="3.5" y="5" width="17" height="14" rx="2" />
            <path d="m3.5 16 5-5 4 4 2.5-2.5 5.5 5.5" />
          </svg>
        </span>
        <span class="tw-min-w-0">
          <span
            class="tw-block tw-truncate tw-text-[0.9375rem] tw-font-semibold tw-text-ink-primary"
          >
            {{ sleeve.title }}
          </span>
          <span class="tw-block tw-truncate tw-text-[0.8125rem] tw-text-ink-muted">
            {{ sleeve.detail }}
          </span>
        </span>
      </li>
    </ul>
  </section>

  <section
    v-else
    role="status"
    data-testid="library-no-results"
    class="tw-flex tw-flex-col tw-items-center tw-text-center"
    :class="compact ? 'tw-py-8' : 'tw-py-16'"
  >
    <span
      class="tw-grid tw-size-14 tw-place-items-center tw-rounded-card tw-bg-surface-2 tw-text-ink-muted tw-ring-1 tw-ring-inset tw-ring-hairline"
      aria-hidden="true"
    >
      <svg
        class="tw-size-4"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <circle cx="11" cy="11" r="6.5" />
        <path d="m16 16 4 4" />
      </svg>
    </span>
    <h2
      class="tw-m-0 tw-mt-4 tw-max-w-full tw-break-words tw-font-display tw-text-[1.625rem] tw-leading-tight tw-text-ink-primary"
    >
      {{ noResultsHeading }}
    </h2>
    <p
      class="tw-m-0 tw-mt-2 tw-max-w-[46ch] tw-text-[0.9375rem] tw-leading-relaxed tw-text-ink-muted"
    >
      {{ noResultsBody }}
    </p>
    <div class="tw-mt-5 tw-flex tw-flex-wrap tw-justify-center tw-gap-2">
      <button
        v-if="hasQuery || favoritesOnly"
        type="button"
        data-testid="library-clear-search"
        class="tw-relative tw-isolate tw-inline-flex tw-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border-0 tw-bg-transparent tw-px-4 tw-text-sm tw-font-semibold tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 motion-reduce:before:tw-duration-fast focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="BUTTON_MOTION"
        @click="$emit('clear-search')"
      >
        <svg
          class="tw-size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
        {{ clearLabel }}
      </button>
      <button
        v-if="canSearchAll"
        type="button"
        data-testid="library-search-all"
        class="tw-inline-flex tw-h-11 tw-items-center tw-rounded-full tw-border-0 tw-bg-ink-primary tw-px-4 tw-text-sm tw-font-semibold tw-text-canvas focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="BUTTON_MOTION"
        @click="$emit('search-all')"
      >
        Search all types
      </button>
    </div>
  </section>
</template>
