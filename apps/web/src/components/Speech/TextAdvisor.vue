<script setup lang="ts">
import type { TtsDoc } from '@visual-ai/shared';
import { computed } from 'vue';

import { useTtsAdvice } from '@/composables/useTtsAdvice';

const SPLIT_SUGGESTION =
  'Long scripts read better in parts. Split this one and generate each part.';
const ESTIMATE_NOTE =
  'Estimated cost. Minimax bills by tokens, so the final cost can differ slightly.';

const props = defineProps<{
  doc: TtsDoc;
  chars: number;
  limit: number;
  estimated: boolean;
  modelLabel: string;
}>();

defineSlots<{ counter?: () => unknown }>();

const advice = useTtsAdvice({
  doc: () => props.doc,
  chars: () => props.chars,
  limit: () => props.limit,
  estimatedCost: () => props.estimated,
});

const warning = computed(() => {
  if (advice.level.value === 'over') {
    return `Over the ${props.modelLabel} limit by ${(-advice.remaining.value).toLocaleString()} characters. Shorten it to generate.`;
  }
  if (advice.level.value === 'near') {
    return `${advice.remaining.value.toLocaleString()} characters left for ${props.modelLabel}.`;
  }
  return '';
});

const hasNotes = computed(() => advice.level.value !== 'ok' || advice.isEstimated.value);
</script>

<template>
  <div data-testid="text-advisor">
    <div
      v-if="hasNotes"
      class="tw-mx-3.5 tw-my-2.5 tw-flex tw-items-start tw-gap-2.5 tw-rounded-xl tw-bg-surface-1 tw-px-3 tw-py-2 tw-text-[0.8125rem] tw-leading-snug tw-text-ink-muted"
    >
      <svg
        class="tw-mt-px tw-size-4 tw-shrink-0 tw-text-accent-text"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3.5l1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7z" />
        <path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
      </svg>
      <div class="tw-min-w-0">
        <p
          v-if="warning"
          class="tw-m-0 tw-font-semibold"
          :class="
            advice.level.value === 'over'
              ? 'advisor-warning--over tw-text-error'
              : 'tw-text-ink-primary'
          "
          role="status"
          data-testid="advisor-warning"
        >
          {{ warning }}
        </p>
        <p v-if="advice.level.value !== 'ok'" class="tw-m-0" data-testid="advisor-split">
          {{ SPLIT_SUGGESTION }}
        </p>
        <p v-if="advice.isEstimated.value" class="tw-m-0" data-testid="advisor-estimate">
          {{ ESTIMATE_NOTE }}
        </p>
      </div>
    </div>
    <div
      class="tw-flex tw-min-h-9 tw-items-center tw-gap-3 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-px-[1.125rem] tw-text-xs tw-text-ink-muted max-md:tw-min-h-11"
    >
      <span
        class="tw-inline-flex tw-items-center tw-gap-1.5 tw-whitespace-nowrap"
        data-testid="advisor-length"
      >
        <svg
          class="tw-size-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
        About {{ advice.spokenLabel.value }} spoken
      </span>
      <RouterLink
        to="/faqs"
        class="tw-relative tw-inline-flex tw-items-center tw-whitespace-nowrap tw-rounded tw-text-ink max-md:tw-min-h-11 tw-underline tw-decoration-border tw-underline-offset-4 after:tw-absolute after:-tw-inset-x-1 after:-tw-inset-y-2.5 max-md:after:tw-inset-y-0 after:tw-content-[''] hover:tw-text-ink-primary hover:tw-decoration-current focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        data-testid="advisor-faq"
      >
        Speech help
      </RouterLink>
      <span class="tw-ml-auto"><slot name="counter" /></span>
    </div>
  </div>
</template>
