<script setup lang="ts">
import { computed } from 'vue';

import { RATING_VALUES } from '@/utils/feedbackUi';

const props = defineProps<{
  /** Keyed by rating value as a string ("1"–"5"). */
  countByRating: Record<string, number>;
  activeRating: number | '';
}>();

const emit = defineEmits<{ 'select-rating': [rating: number | ''] }>();

/** Highest rating first, the way people read a review breakdown. */
const rows = computed(() => {
  const counts = [...RATING_VALUES].reverse().map((value) => ({
    value,
    count: props.countByRating[String(value)] ?? 0,
  }));
  const max = Math.max(1, ...counts.map((row) => row.count));
  return counts.map((row) => ({ ...row, share: row.count / max }));
});

function toggle(value: number) {
  emit('select-rating', props.activeRating === value ? '' : value);
}
</script>

<template>
  <ul
    class="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0"
    aria-label="Ratings breakdown, select one to filter"
  >
    <li v-for="row in rows" :key="row.value">
      <button
        type="button"
        class="rating-bar"
        :class="{
          'is-active': activeRating === row.value,
          'is-dimmed': activeRating !== '' && activeRating !== row.value,
        }"
        :aria-pressed="activeRating === row.value"
        :aria-label="`${row.value} stars: ${row.count}`"
        :data-testid="`rating-bar-${row.value}`"
        @click="toggle(row.value)"
      >
        <span class="tw-w-3 tw-text-right tw-tabular-nums tw-text-ink-secondary" aria-hidden="true">
          {{ row.value }}
        </span>
        <span class="rating-track" aria-hidden="true">
          <span class="rating-fill" :style="{ transform: `scaleX(${row.share})` }" />
        </span>
        <span class="tw-w-6 tw-tabular-nums tw-text-ink-muted" aria-hidden="true">
          {{ row.count }}
        </span>
      </button>
    </li>
  </ul>
</template>

<style scoped lang="scss">
$ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);

.rating-bar {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
  // Compact for a mouse; full 44px touch targets on touch screens.
  min-height: 30px;
  padding: 0 0.375rem;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-size: 0.8125rem;
  cursor: pointer;
  transition:
    background-color 150ms $ease-out-expo,
    opacity 150ms $ease-out-expo;

  &:hover {
    background: rgb(var(--tw-surface-2));
  }

  &.is-active {
    background: rgb(var(--tw-surface-2));
  }

  &.is-dimmed {
    opacity: 0.45;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: -2px;
  }

  @media (pointer: coarse) {
    min-height: 44px;
  }
}

.rating-track {
  flex: 1;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: rgb(var(--tw-surface-3) / 0.6);
}

.rating-fill {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: rgb(var(--tw-accent));
  transform-origin: left;
  transition: transform 400ms $ease-out-expo;
}

@media (prefers-reduced-motion: reduce) {
  .rating-bar,
  .rating-fill {
    transition: none;
  }
}
</style>
