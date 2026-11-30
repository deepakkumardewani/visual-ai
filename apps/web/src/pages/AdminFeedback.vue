<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, watch } from 'vue';

import AdminHeader from '@/components/Admin/AdminHeader.vue';
import FeedbackDetailPanel from '@/components/Admin/FeedbackDetailPanel.vue';
import FeedbackFilterBar from '@/components/Admin/FeedbackFilterBar.vue';
import FeedbackList from '@/components/Admin/FeedbackList.vue';
import FeedbackOverview from '@/components/Admin/FeedbackOverview.vue';
import { useAdminFeedback } from '@/composables/useAdminFeedback';
import { useListKeyboardNav } from '@/composables/useListKeyboardNav';
import { usePageSeo } from '@/composables/usePageSeo';

const SKELETON_ROW_COUNT = 6;
/** Matches `lg:` in the template: below it the list and detail swap, so focus has to follow. */
const SPLIT_VIEW_QUERY = '(min-width: 1024px)';

usePageSeo({
  title: 'Feedback inbox – Visual AI',
  description: 'Admin inbox for user feedback.',
  path: '/admin/feedback',
  robots: 'noindex,nofollow',
});

const admin = useAdminFeedback();
const { filters, items, summary, state, selected, selectedId, saving, saveError } = admin;

const isSplitView = () => window.matchMedia(SPLIT_VIEW_QUERY).matches;
const rowSelector = (id: string) => `[data-testid="feedback-row-${id}"]`;

function focusAfterSwap(selector: string) {
  if (isSplitView()) return;
  void nextTick(() => document.querySelector<HTMLElement>(selector)?.focus());
}

function onSelect(id: string) {
  admin.select(id);
  focusAfterSwap('[data-testid="feedback-detail"]');
}

function onBack() {
  const id = selectedId.value;
  admin.select(null);
  if (id) focusAfterSwap(rowSelector(id));
}

function onSelectRating(rating: number | '') {
  filters.value = { ...filters.value, rating, page: 1 };
}

function onStep(step: number) {
  admin.selectAdjacent(step);
  const id = selectedId.value;
  if (!id) return;
  void nextTick(() =>
    document.querySelector(rowSelector(id))?.scrollIntoView({ block: 'nearest' }),
  );
}

// The reading pane is never empty on desktop: open the newest item once a page lands.
watch(items, (list) => {
  if (!selectedId.value && list.length && isSplitView()) admin.select(list[0].id);
});

useListKeyboardNav(onStep);
onMounted(admin.load);
onBeforeUnmount(admin.dispose);
</script>

<template>
  <main
    class="tw-mx-auto tw-flex tw-w-full tw-max-w-[1280px] tw-flex-col tw-gap-6 tw-px-4 tw-py-8 sm:tw-px-6"
  >
    <AdminHeader title="Feedback">
      <p class="tw-m-0 tw-hidden tw-text-xs tw-text-ink-faint lg:tw-block">
        <kbd class="kbd">j</kbd> <kbd class="kbd">k</kbd> to move between items
      </p>
    </AdminHeader>

    <FeedbackOverview
      :summary="summary"
      :loading="state === 'loading'"
      :active-rating="filters.rating"
      @select-rating="onSelectRating"
    />

    <FeedbackFilterBar
      v-model="filters"
      :summary="summary"
      :has-filters="admin.hasFilters.value"
      @reset="admin.resetFilters"
    />

    <div
      v-if="state === 'error' || state === 'rate-limited'"
      role="alert"
      class="tw-flex tw-flex-col tw-items-start tw-gap-3 tw-rounded-card tw-border tw-border-border tw-bg-surface-1 tw-p-5"
    >
      <p class="tw-m-0 tw-text-sm tw-text-ink-primary">
        {{
          state === 'rate-limited'
            ? 'Too many requests. Wait a few minutes, then reload the list.'
            : 'Could not load feedback.'
        }}
      </p>
      <button type="button" class="admin-btn" @click="admin.load">Try again</button>
    </div>

    <div
      v-else-if="state === 'loading' && !items.length"
      class="tw-flex tw-flex-col tw-gap-px tw-overflow-hidden tw-rounded-card tw-border tw-border-border lg:tw-w-[380px]"
      aria-busy="true"
      aria-label="Loading feedback"
    >
      <div
        v-for="n in SKELETON_ROW_COUNT"
        :key="n"
        class="tw-h-[72px] tw-animate-pulse tw-bg-surface-2 motion-reduce:tw-animate-none"
      />
    </div>

    <div
      v-else-if="state === 'ready' && !items.length"
      class="tw-flex tw-flex-col tw-items-start tw-gap-3 tw-rounded-card tw-border tw-border-dashed tw-border-border tw-p-8"
    >
      <p class="tw-m-0 tw-text-base tw-text-ink-primary">
        {{ admin.hasFilters.value ? 'Nothing matches these filters.' : 'No feedback yet.' }}
      </p>
      <p v-if="!admin.hasFilters.value" class="tw-m-0 tw-text-sm tw-text-ink-muted">
        Ratings from the in-app prompt and messages from the feedback menu land here.
      </p>
      <button
        v-if="admin.hasFilters.value"
        type="button"
        class="admin-btn"
        @click="admin.resetFilters"
      >
        Clear filters
      </button>
    </div>

    <div
      v-else
      class="tw-grid tw-overflow-clip tw-rounded-card tw-border tw-border-border tw-bg-surface-1 lg:tw-grid-cols-[380px_minmax(0,1fr)]"
      :aria-busy="state === 'loading'"
    >
      <div
        class="tw-min-w-0 tw-flex-col lg:tw-border-r lg:tw-border-border"
        :class="selected ? 'tw-hidden lg:tw-flex' : 'tw-flex'"
      >
        <FeedbackList :items="items" :selected-id="selectedId" @select="onSelect" />
        <nav
          v-if="admin.pageCount.value > 1"
          class="tw-mt-auto tw-flex tw-items-center tw-justify-between tw-gap-2 tw-border-t tw-border-border tw-p-3"
          aria-label="Pages"
        >
          <button
            type="button"
            class="admin-btn"
            :disabled="filters.page <= 1"
            @click="admin.goToPage(filters.page - 1)"
          >
            Previous
          </button>
          <span class="tw-text-sm tw-tabular-nums tw-text-ink-muted">
            {{ filters.page }} / {{ admin.pageCount.value }}
          </span>
          <button
            type="button"
            class="admin-btn"
            :disabled="filters.page >= admin.pageCount.value"
            @click="admin.goToPage(filters.page + 1)"
          >
            Next
          </button>
        </nav>
      </div>
      <div
        class="tw-min-w-0 lg:tw-sticky lg:tw-top-0 lg:tw-max-h-screen lg:tw-self-start lg:tw-overflow-y-auto"
        :class="selected ? 'tw-block' : 'tw-hidden lg:tw-block'"
      >
        <FeedbackDetailPanel
          v-if="selected"
          :item="selected"
          :saving="saving"
          :save-error="saveError"
          :failed-saves="admin.failedSaves.value"
          :saved="admin.saved.value"
          @back="onBack"
          @update-status="admin.setStatus"
          @save-note="admin.saveNote"
        />
      </div>
    </div>
  </main>
</template>

<style scoped lang="scss">
@use '../components/Admin/admin-button' as admin;

.admin-btn {
  @include admin.admin-btn;
}

.kbd {
  display: inline-block;
  min-width: 1.25rem;
  padding: 0 0.3rem;
  border: 1px solid rgb(var(--tw-border));
  border-radius: 4px;
  color: rgb(var(--tw-ink-muted));
  font-family: inherit;
  font-size: 0.6875rem;
  text-align: center;
}
</style>
