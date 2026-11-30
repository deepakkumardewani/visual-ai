<script setup lang="ts">
import { FEEDBACK_STATUSES, FEEDBACK_TYPES } from '@visual-ai/shared';
import { computed, ref } from 'vue';

import FeedbackSelect from '@/components/Admin/FeedbackSelect.vue';

import type { AdminFeedbackFilters, AdminFeedbackSummary } from '@/types/feedback';
import { RATING_VALUES, STATUS_LABELS, TYPE_LABELS } from '@/utils/feedbackUi';

const props = defineProps<{
  hasFilters: boolean;
  summary: AdminFeedbackSummary | null;
}>();
const emit = defineEmits<{ reset: [] }>();

const filters = defineModel<AdminFeedbackFilters>({ required: true });

const RATING_OPTIONS = RATING_VALUES.map((value) => ({ value, label: `${value}` }));
const DATE_INPUT_CLASS =
  'tw-min-h-[44px] tw-w-full tw-rounded-md tw-border tw-border-border tw-bg-surface-2/60 tw-px-3 tw-text-sm tw-text-ink-primary focus:tw-border-gold/55 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-gold/15';

function sumOf(counts: Record<string, number> | undefined): number | undefined {
  return counts ? Object.values(counts).reduce((sum, count) => sum + count, 0) : undefined;
}

const statusTabs = computed(() => [
  { value: '' as const, label: 'All', count: sumOf(props.summary?.countByStatus) },
  ...FEEDBACK_STATUSES.map((value) => ({
    value,
    label: STATUS_LABELS[value],
    count: props.summary?.countByStatus[value],
  })),
]);

const typeChips = computed(() => [
  { value: '' as const, label: 'Any type', count: undefined },
  ...FEEDBACK_TYPES.map((value) => ({
    value,
    label: TYPE_LABELS[value],
    count: props.summary?.countByType[value],
  })),
]);

/** Rating, dates and "quotable" live behind a disclosure; the badge says how many are set. */
const extraCount = computed(
  () =>
    [filters.value.rating, filters.value.from, filters.value.to, filters.value.testimonial].filter(
      Boolean,
    ).length,
);
const moreOpen = ref(extraCount.value > 0);

/** Any filter change goes back to page 1 so the user never lands on an empty page. */
function update<K extends keyof AdminFeedbackFilters>(key: K, value: AdminFeedbackFilters[K]) {
  filters.value = { ...filters.value, [key]: value, page: 1 };
}
</script>

<template>
  <form class="tw-flex tw-flex-col tw-gap-3" aria-label="Filter feedback" @submit.prevent>
    <div
      class="tw-flex tw-gap-1 tw-overflow-x-auto tw-border-b tw-border-border"
      role="group"
      aria-label="Status"
    >
      <button
        v-for="tab in statusTabs"
        :key="tab.value"
        type="button"
        :aria-pressed="filters.status === tab.value"
        class="status-tab"
        :class="{ 'is-active': filters.status === tab.value }"
        @click="update('status', tab.value)"
      >
        {{ tab.label }}
        <span v-if="tab.count !== undefined" class="tab-count">{{ tab.count }}</span>
      </button>
    </div>

    <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2">
      <div class="tw-flex tw-flex-wrap tw-gap-1.5" role="group" aria-label="Filter by type">
        <button
          v-for="chip in typeChips"
          :key="chip.value"
          type="button"
          class="type-chip"
          :aria-pressed="filters.type === chip.value"
          @click="update('type', chip.value)"
        >
          {{ chip.label }}
          <span v-if="chip.count !== undefined" class="tw-tabular-nums tw-opacity-70">
            {{ chip.count }}
          </span>
        </button>
      </div>
      <div class="tw-ml-auto tw-flex tw-items-center tw-gap-1">
        <button
          type="button"
          class="quiet-btn"
          :aria-expanded="moreOpen"
          aria-controls="feedback-more-filters"
          @click="moreOpen = !moreOpen"
        >
          More filters
          <span
            v-if="extraCount"
            class="tw-rounded-full tw-bg-accent-subtle tw-px-2 tw-text-xs tw-tabular-nums tw-text-accent"
          >
            {{ extraCount }}
          </span>
        </button>
        <button
          v-if="hasFilters"
          type="button"
          class="quiet-btn tw-underline"
          @click="emit('reset')"
        >
          Clear
        </button>
      </div>
    </div>

    <div
      v-show="moreOpen"
      id="feedback-more-filters"
      class="tw-grid tw-grid-cols-2 tw-items-end tw-gap-3 md:tw-grid-cols-4"
    >
      <FeedbackSelect
        :model-value="filters.rating"
        label="Rating"
        any-label="Any rating"
        :options="RATING_OPTIONS"
        @update:model-value="update('rating', $event === '' ? '' : Number($event))"
      />
      <label
        class="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-text-xs tw-font-medium tw-text-ink-muted"
      >
        From
        <input
          type="date"
          :value="filters.from"
          :max="filters.to || undefined"
          :class="DATE_INPUT_CLASS"
          @input="update('from', ($event.target as HTMLInputElement).value)"
        />
      </label>
      <label
        class="tw-flex tw-min-w-0 tw-flex-col tw-gap-1 tw-text-xs tw-font-medium tw-text-ink-muted"
      >
        To
        <input
          type="date"
          :value="filters.to"
          :min="filters.from || undefined"
          :class="DATE_INPUT_CLASS"
          @input="update('to', ($event.target as HTMLInputElement).value)"
        />
      </label>
      <label
        class="tw-col-span-2 tw-flex tw-min-h-[44px] tw-cursor-pointer tw-items-center tw-gap-2 tw-text-sm tw-text-ink-primary md:tw-col-span-1"
      >
        <input
          type="checkbox"
          class="tw-h-4 tw-w-4 tw-accent-gold"
          :checked="filters.testimonial"
          @change="update('testimonial', ($event.target as HTMLInputElement).checked)"
        />
        Quotable only
      </label>
    </div>
  </form>
</template>

<style scoped lang="scss">
$ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);

@mixin focus-ring($offset: 2px) {
  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: $offset;
  }
}

.status-tab {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.375rem;
  min-height: 44px;
  padding: 0 0.75rem;
  margin-bottom: -1px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: rgb(var(--tw-ink-muted));
  font-size: 0.875rem;
  cursor: pointer;
  transition: color 150ms $ease-out-expo;

  &:hover {
    color: rgb(var(--tw-ink-primary));
  }

  &.is-active {
    border-bottom-color: rgb(var(--tw-accent));
    color: rgb(var(--tw-ink-primary));
    font-weight: 600;
  }

  @include focus-ring(-2px);
}

.tab-count {
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  font-weight: 400;
  color: rgb(var(--tw-ink-faint));

  .is-active & {
    color: rgb(var(--tw-ink-muted));
  }
}

.type-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  min-height: 36px;
  padding: 0 0.75rem;
  border: 1px solid rgb(var(--tw-border));
  border-radius: 9999px;
  background: transparent;
  color: rgb(var(--tw-ink-secondary));
  font-size: 0.8125rem;
  cursor: pointer;
  transition:
    background-color 150ms $ease-out-expo,
    color 150ms $ease-out-expo;

  &:hover {
    background: rgb(var(--tw-surface-2));
  }

  &[aria-pressed='true'] {
    border-color: transparent;
    background: rgb(var(--tw-accent) / 0.14);
    color: rgb(var(--tw-ink-primary));
    font-weight: 600;
  }

  @include focus-ring;

  @media (pointer: coarse) {
    min-height: 44px;
  }
}

.quiet-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  padding: 0 0.5rem;
  border: 0;
  background: transparent;
  color: rgb(var(--tw-ink-muted));
  font-size: 0.875rem;
  cursor: pointer;

  &:hover {
    color: rgb(var(--tw-ink-primary));
  }

  @include focus-ring;
}

@media (prefers-reduced-motion: reduce) {
  .status-tab,
  .type-chip {
    transition: none;
  }
}
</style>
