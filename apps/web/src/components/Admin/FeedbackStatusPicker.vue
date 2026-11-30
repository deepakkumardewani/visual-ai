<script setup lang="ts">
import { FEEDBACK_STATUSES } from '@visual-ai/shared';
import type { FeedbackStatus } from '@visual-ai/shared';
import { ref } from 'vue';

import { STATUS_LABELS } from '@/utils/feedbackUi';

defineProps<{ disabled: boolean }>();

const status = defineModel<FeedbackStatus>({ required: true });
const buttons = ref<HTMLButtonElement[]>([]);

const ARROW_STEPS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * Arrows only move focus (wrapping); Space/Enter picks. Every pick is a save, so selecting on
 * each arrow press would fire a PATCH per status passed over.
 */
function onKeydown(event: KeyboardEvent, index: number) {
  const step = ARROW_STEPS[event.key];
  if (!step) return;
  event.preventDefault();
  const next = (index + step + FEEDBACK_STATUSES.length) % FEEDBACK_STATUSES.length;
  buttons.value[next]?.focus();
}
</script>

<template>
  <div class="tw-flex tw-flex-col tw-gap-2">
    <span id="feedback-status-label" class="tw-text-xs tw-font-medium tw-text-ink-muted">
      Status
    </span>
    <div
      role="radiogroup"
      aria-labelledby="feedback-status-label"
      class="tw-flex tw-flex-wrap tw-gap-1.5"
      data-testid="feedback-status"
    >
      <button
        v-for="(value, index) in FEEDBACK_STATUSES"
        :key="value"
        ref="buttons"
        type="button"
        role="radio"
        class="status-option"
        :aria-checked="status === value"
        :tabindex="status === value ? 0 : -1"
        :disabled="disabled"
        @click="status = value"
        @keydown="onKeydown($event, index)"
      >
        {{ STATUS_LABELS[value] }}
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
$ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);

.status-option {
  min-height: 40px;
  padding: 0 0.875rem;
  border: 1px solid rgb(var(--tw-border));
  border-radius: 9999px;
  background: transparent;
  color: rgb(var(--tw-ink-secondary));
  font-size: 0.875rem;
  cursor: pointer;
  transition:
    background-color 150ms $ease-out-expo,
    color 150ms $ease-out-expo,
    border-color 150ms $ease-out-expo;

  &:hover:not(:disabled) {
    background: rgb(var(--tw-surface-2));
    color: rgb(var(--tw-ink-primary));
  }

  &[aria-checked='true'] {
    border-color: rgb(var(--tw-accent));
    background: rgb(var(--tw-accent) / 0.14);
    color: rgb(var(--tw-ink-primary));
    font-weight: 600;
  }

  &:disabled {
    cursor: progress;
    opacity: 0.6;
  }

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }

  @media (pointer: coarse) {
    min-height: 44px;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
</style>
