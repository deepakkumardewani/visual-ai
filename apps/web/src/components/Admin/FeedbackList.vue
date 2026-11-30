<script setup lang="ts">
import type { AdminFeedbackItem } from '@/types/feedback';

import { FEEDBACK_RATING_MAX } from '@visual-ai/shared';

import { STATUS_LABELS, TYPE_LABELS, formatFeedbackDay, isLowRating } from '@/utils/feedbackUi';

defineProps<{
  items: AdminFeedbackItem[];
  selectedId: string | null;
}>();

const emit = defineEmits<{ select: [id: string] }>();
</script>

<template>
  <ul class="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0" aria-label="Feedback">
    <li
      v-for="item in items"
      :key="item.id"
      class="tw-border-b tw-border-border last:tw-border-b-0"
    >
      <button
        type="button"
        :aria-current="selectedId === item.id ? 'true' : undefined"
        :data-testid="`feedback-row-${item.id}`"
        class="feedback-row"
        :class="{ 'is-selected': selectedId === item.id }"
        @click="emit('select', item.id)"
      >
        <span
          class="tw-mt-1.5 tw-h-2 tw-w-2 tw-shrink-0 tw-rounded-full"
          :class="item.status === 'new' ? 'tw-bg-accent' : 'tw-bg-transparent'"
          aria-hidden="true"
        />
        <span class="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-1">
          <span class="tw-flex tw-items-baseline tw-gap-2 tw-text-xs tw-text-ink-muted">
            <span class="tw-font-semibold tw-uppercase tw-tracking-wide">
              {{ TYPE_LABELS[item.type] }}
            </span>
            <span
              v-if="item.rating"
              class="tw-tabular-nums"
              :class="isLowRating(item.rating) ? 'tw-font-semibold tw-text-ink-primary' : ''"
            >
              <span class="tw-sr-only">Rated {{ item.rating }} of {{ FEEDBACK_RATING_MAX }}</span>
              <span aria-hidden="true">★ {{ item.rating }}</span>
              <template v-if="isLowRating(item.rating)"> · Low</template>
            </span>
            <span v-if="item.testimonialConsent" class="tw-text-gold">Quotable</span>
            <span class="tw-ml-auto tw-shrink-0 tw-tabular-nums">
              <span v-if="item.status === 'new'" class="tw-sr-only">New, </span>
              <template v-else>{{ STATUS_LABELS[item.status] }} · </template>
              {{ formatFeedbackDay(item.createdAt) }}
            </span>
          </span>
          <span
            v-if="item.message"
            class="tw-line-clamp-2 tw-text-sm tw-leading-snug tw-text-ink-primary"
            :class="{ 'tw-font-semibold': item.status === 'new' }"
          >
            {{ item.message }}
          </span>
          <span v-else class="tw-text-sm tw-italic tw-text-ink-faint">Rating only, no message</span>
        </span>
      </button>
    </li>
  </ul>
</template>

<style scoped lang="scss">
.feedback-row {
  display: flex;
  gap: 0.625rem;
  width: 100%;
  padding: 0.75rem 0.75rem 0.75rem 0.625rem;
  border: 0;
  border-radius: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    background: rgb(var(--tw-surface-2) / 0.6);
  }

  &.is-selected {
    background: rgb(var(--tw-surface-2));
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: -2px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
</style>
