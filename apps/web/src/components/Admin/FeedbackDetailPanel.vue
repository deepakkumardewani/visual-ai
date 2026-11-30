<script setup lang="ts">
import { faCheck, faChevronLeft, faCopy, faEnvelope } from '@/plugins/icons';
import { FEEDBACK_ADMIN_NOTE_MAX_LENGTH, FEEDBACK_RATING_MAX } from '@visual-ai/shared';
import type { FeedbackStatus } from '@visual-ai/shared';
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import FeedbackStatusPicker from '@/components/Admin/FeedbackStatusPicker.vue';
import FeedbackSubmitButton from '@/components/Feedback/FeedbackSubmitButton.vue';
import FeedbackTextField from '@/components/Feedback/FeedbackTextField.vue';

import type { AdminFeedbackItem } from '@/types/feedback';
import { createLogger } from '@/utils/logger';
import {
  FEEDBACK_ERROR_TEXT_CLASS,
  TYPE_LABELS,
  formatFeedbackDate,
  formatTestimonial,
  isLowRating,
} from '@/utils/feedbackUi';

const COPIED_RESET_MS = 2000;

const log = createLogger('feedback-admin');

const props = defineProps<{
  item: AdminFeedbackItem;
  /** Which write is in flight, so only that control shows busy. */
  saving: 'status' | 'note' | null;
  saveError: string;
  /** Count of failed saves; each one resets the status picker to the stored value. */
  failedSaves: number;
  /** Which write just succeeded, for the "Saved" confirmation. */
  saved: 'status' | 'note' | null;
}>();

const emit = defineEmits<{
  back: [];
  'update-status': [status: FeedbackStatus];
  'save-note': [note: string];
}>();

const note = ref(props.item.adminNote);
const copied = ref(false);
const copyFailed = ref(false);
const statusDraft = ref<FeedbackStatus>(props.item.status);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => props.item.id,
  () => {
    note.value = props.item.adminNote;
    copied.value = false;
    copyFailed.value = false;
  },
);

watch(
  () => props.item.status,
  (status) => (statusDraft.value = status),
);

// A rejected save leaves `item.status` unchanged, so the optimistic pick must be pulled back.
watch(
  () => props.failedSaves,
  () => (statusDraft.value = props.item.status),
);

onBeforeUnmount(() => clearTimeout(copiedTimer));

function onStatusChange(status: FeedbackStatus) {
  statusDraft.value = status;
  emit('update-status', status);
}

const canCopyTestimonial = computed(
  () => props.item.testimonialConsent && props.item.message.trim().length > 0,
);
const noteChanged = computed(() => note.value.trim() !== props.item.adminNote);

const contextRows = computed(() => {
  const { context } = props.item;
  return [
    ['Page', context.route],
    ['Model', context.lastModelId],
    ['Plan', context.plan],
    ['Credits', context.creditsTier],
    ['Version', context.appVersion],
    ['Viewport', context.viewport ? `${context.viewport.w} × ${context.viewport.h}` : undefined],
    ['Browser', context.userAgent],
  ].filter((row): row is [string, string] => Boolean(row[1]));
});

function flashCopyResult(ok: boolean) {
  copied.value = ok;
  copyFailed.value = !ok;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copied.value = false;
    copyFailed.value = false;
  }, COPIED_RESET_MS);
}

async function copyTestimonial() {
  try {
    await navigator.clipboard.writeText(
      formatTestimonial(props.item.message, props.item.displayName),
    );
  } catch (error) {
    log.warn('copy testimonial failed', { error });
    flashCopyResult(false);
    return;
  }
  flashCopyResult(true);
}
</script>

<template>
  <article
    class="tw-flex tw-flex-col tw-gap-6 tw-p-5 focus:tw-outline-none sm:tw-p-8"
    aria-label="Feedback detail"
    tabindex="-1"
    data-testid="feedback-detail"
  >
    <button
      type="button"
      class="tw-inline-flex tw-min-h-[44px] tw-w-fit tw-items-center tw-gap-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-text-ink-muted hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent lg:tw-hidden"
      @click="emit('back')"
    >
      <font-awesome-icon :icon="faChevronLeft" aria-hidden="true" />
      All feedback
    </button>

    <header class="tw-flex tw-items-start tw-justify-between tw-gap-6">
      <div class="tw-flex tw-min-w-0 tw-flex-col tw-gap-2">
        <p
          class="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-ink-muted"
        >
          {{ TYPE_LABELS[item.type] }} · {{ formatFeedbackDate(item.createdAt) }}
          <template v-if="item.context.route"> · {{ item.context.route }}</template>
        </p>
        <a
          v-if="item.email"
          :href="`mailto:${item.email}`"
          class="tw-inline-flex tw-min-h-[32px] tw-w-fit tw-max-w-full tw-items-center tw-gap-2 tw-break-all tw-text-sm tw-text-ink-secondary tw-underline-offset-4 hover:tw-text-ink-primary hover:tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        >
          <font-awesome-icon :icon="faEnvelope" class="tw-text-ink-faint" aria-hidden="true" />
          {{ item.email }}
        </a>
      </div>
      <p v-if="item.rating" class="tw-m-0 tw-flex tw-shrink-0 tw-flex-col tw-items-end tw-gap-1">
        <span class="tw-sr-only">Rated {{ item.rating }} of {{ FEEDBACK_RATING_MAX }}</span>
        <span
          class="tw-font-display tw-text-4xl tw-leading-none tw-tabular-nums tw-text-ink-primary"
          aria-hidden="true"
          >{{ item.rating
          }}<span class="tw-font-body tw-text-base tw-text-ink-muted"
            >/{{ FEEDBACK_RATING_MAX }}</span
          ></span
        >
        <span
          v-if="isLowRating(item.rating)"
          class="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-ink-secondary"
          >Low rating</span
        >
      </p>
    </header>

    <p
      v-if="item.message"
      class="tw-m-0 tw-max-w-prose tw-whitespace-pre-wrap tw-break-words tw-text-lg tw-leading-relaxed tw-text-ink-primary"
    >
      {{ item.message }}
    </p>
    <p v-else class="tw-m-0 tw-text-base tw-italic tw-text-ink-faint">
      Rating only, no written message.
    </p>

    <div
      v-if="item.testimonialConsent"
      class="tw-flex tw-max-w-prose tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-rounded-md tw-bg-gold/10 tw-p-3"
    >
      <p class="tw-m-0 tw-text-sm tw-text-ink-primary">
        Can be quoted<template v-if="item.displayName">
          as <strong>{{ item.displayName }}</strong></template
        >
      </p>
      <button
        type="button"
        :disabled="!canCopyTestimonial"
        class="tw-inline-flex tw-min-h-[44px] tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-gold/50 tw-bg-transparent tw-px-4 tw-text-sm tw-font-semibold tw-text-gold tw-transition-colors tw-duration-fast hover:tw-bg-gold/10 disabled:tw-opacity-45 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-gold motion-reduce:tw-transition-none"
        @click="copyTestimonial"
      >
        <font-awesome-icon :icon="copied ? faCheck : faCopy" aria-hidden="true" />
        {{ copied ? 'Copied' : 'Copy testimonial' }}
      </button>
      <p
        role="status"
        class="tw-m-0 tw-basis-full tw-text-sm"
        :class="copyFailed ? FEEDBACK_ERROR_TEXT_CLASS : 'tw-sr-only'"
        data-testid="copy-status"
      >
        <template v-if="copyFailed"
          >Couldn't copy. Select the message and copy it by hand.</template
        >
      </p>
    </div>

    <section
      class="tw-flex tw-max-w-prose tw-flex-col tw-gap-5 tw-border-t tw-border-border tw-pt-6"
      aria-label="Triage"
    >
      <FeedbackStatusPicker
        :model-value="statusDraft"
        :disabled="saving !== null"
        @update:model-value="onStatusChange"
      />

      <form
        class="tw-flex tw-flex-col tw-gap-3"
        novalidate
        @submit.prevent="emit('save-note', note.trim())"
      >
        <FeedbackTextField
          v-model="note"
          label="Admin note"
          placeholder="Internal only, never shown to the user"
          :max-length="FEEDBACK_ADMIN_NOTE_MAX_LENGTH"
          :rows="3"
          :disabled="saving === 'note'"
        />
        <div class="tw-flex tw-items-center tw-gap-4">
          <FeedbackSubmitButton
            :disabled="!noteChanged"
            :loading="saving === 'note'"
            loading-label="Saving…"
          >
            Save note
          </FeedbackSubmitButton>
          <p
            role="status"
            class="tw-m-0 tw-text-sm tw-text-accent"
            :class="{ 'tw-sr-only': !saved }"
          >
            {{ saved ? 'Saved' : '' }}
          </p>
        </div>
      </form>

      <p v-if="saveError" role="alert" class="tw-m-0 tw-text-sm" :class="FEEDBACK_ERROR_TEXT_CLASS">
        {{ saveError }}
      </p>
    </section>

    <details v-if="contextRows.length" class="tw-max-w-prose tw-text-xs">
      <summary
        class="tw-min-h-[44px] tw-cursor-pointer tw-py-3 tw-text-ink-muted hover:tw-text-ink-primary"
      >
        Context
      </summary>
      <dl class="tw-m-0 tw-grid tw-grid-cols-[auto_1fr] tw-gap-x-4 tw-gap-y-1.5">
        <template v-for="[label, value] in contextRows" :key="label">
          <dt class="tw-text-ink-muted">{{ label }}</dt>
          <dd class="tw-m-0 tw-break-words tw-text-ink-primary">{{ value }}</dd>
        </template>
      </dl>
    </details>
  </article>
</template>
