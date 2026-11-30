<script setup lang="ts">
import { FEEDBACK_OPEN_STATUSES, FEEDBACK_RATING_MAX } from '@visual-ai/shared';
import { computed } from 'vue';

import RatingDistribution from '@/components/Admin/RatingDistribution.vue';

import type { AdminFeedbackSummary } from '@/types/feedback';
import { STATUS_LABELS } from '@/utils/feedbackUi';

const props = defineProps<{
  summary: AdminFeedbackSummary | null;
  loading: boolean;
  activeRating: number | '';
}>();

const emit = defineEmits<{ 'select-rating': [rating: number | ''] }>();

/** "4 new · 8 triaged": the open total split into the statuses that make it up. */
const openBreakdown = computed(() => {
  const counts = props.summary?.countByStatus;
  if (!counts) return '';
  return FEEDBACK_OPEN_STATUSES.filter((status) => counts[status] > 0)
    .map((status) => `${counts[status]} ${STATUS_LABELS[status].toLowerCase()}`)
    .join(' · ');
});

const average = computed(() =>
  props.summary?.avgRating == null ? '–' : props.summary.avgRating.toFixed(1),
);
</script>

<template>
  <section
    class="tw-grid tw-gap-6 tw-border-y tw-border-border tw-py-5 sm:tw-grid-cols-[auto_auto_minmax(0,1fr)] sm:tw-items-center sm:tw-gap-10"
    aria-label="Overview"
    :aria-busy="loading && !summary"
  >
    <div class="tw-flex tw-flex-col tw-gap-1">
      <p class="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-ink-muted">
        Open
      </p>
      <p
        class="tw-m-0 tw-font-display tw-text-4xl tw-leading-none tw-tabular-nums tw-text-ink-primary"
        data-testid="summary-open"
      >
        {{ summary?.open ?? '–' }}
      </p>
      <p class="tw-m-0 tw-min-h-5 tw-text-sm tw-text-ink-muted">
        {{ openBreakdown || (summary ? 'Inbox zero' : '') }}
      </p>
    </div>

    <div class="tw-flex tw-flex-col tw-gap-1">
      <p class="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-ink-muted">
        Avg rating
      </p>
      <p
        class="tw-m-0 tw-font-display tw-text-4xl tw-leading-none tw-tabular-nums tw-text-ink-primary"
        data-testid="summary-avg"
      >
        {{ average
        }}<span class="tw-font-body tw-text-base tw-text-ink-muted"
          >/{{ FEEDBACK_RATING_MAX }}</span
        >
      </p>
      <p class="tw-m-0 tw-min-h-5 tw-text-sm tw-tabular-nums tw-text-ink-muted">
        <template v-if="summary">
          from {{ summary.ratingCount }} {{ summary.ratingCount === 1 ? 'rating' : 'ratings' }}
        </template>
      </p>
    </div>

    <RatingDistribution
      v-if="summary"
      class="sm:tw-max-w-[22rem]"
      :count-by-rating="summary.countByRating"
      :active-rating="activeRating"
      @select-rating="emit('select-rating', $event)"
    />
  </section>
</template>
