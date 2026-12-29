<script setup lang="ts">
/** The whole stage as a drop target: what to drop, a file button and the limits (M1). */
import { computed, ref } from 'vue';

import { FOCUS_PREFERRED_ATTR } from '@/components/Studio/studioFrameTokens';

const props = defineProps<{
  heading: string;
  hint: string;
  limits: string;
  accept: string;
  buttonLabel: string;
  dragging: boolean;
  busy: boolean;
  error: string;
  /** Takes the hint's place while there is something to say about the upload. */
  notice: string;
  testId: string;
  /** What is dropped, or what the tool adds to it. */
  icon?: 'image' | 'video' | 'captions';
  /** Shares the stage with a card, so only the heading, the hint and the button stay. */
  condensed?: boolean;
}>();

const emit = defineEmits<{
  pick: [event: Event];
  dragover: [event: DragEvent];
  dragleave: [];
  drop: [event: DragEvent];
}>();

const input = ref<HTMLInputElement | null>(null);
const errorId = computed(() => `${props.testId}-error`);
</script>

<template>
  <div
    class="tw-relative tw-grid tw-h-full tw-w-full tw-place-items-center tw-p-4 tw-text-center"
    :class="condensed && 'drop-zone--condensed'"
    :data-testid="testId"
    :data-dragging="dragging || undefined"
    @dragover="emit('dragover', $event)"
    @dragleave="emit('dragleave')"
    @drop="emit('drop', $event)"
  >
    <span
      class="drop-zone__frame tw-pointer-events-none tw-absolute tw-inset-2.5 tw-rounded-2xl tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      :class="dragging && 'tw-scale-[0.99] motion-reduce:tw-scale-100'"
      aria-hidden="true"
    />
    <span
      class="tw-pointer-events-none tw-absolute tw-inset-0 tw-bg-accent/15 tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      :class="dragging ? 'tw-opacity-100' : 'tw-opacity-0'"
      aria-hidden="true"
    />
    <div class="tw-relative tw-flex tw-max-w-md tw-flex-col tw-items-center">
      <span
        v-if="!condensed"
        class="tw-mb-3 tw-hidden tw-size-14 tw-place-items-center tw-rounded-2xl tw-bg-canvas tw-text-accent tw-ring-1 tw-ring-inset tw-ring-hairline sm:tw-grid"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          class="tw-size-6"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <rect x="3.5" y="5" width="17" height="14" rx="2" />
          <path
            v-if="icon === 'video'"
            d="M8 5v14M16 5v14M3.5 9.7H8M3.5 14.3H8M16 9.7h4.5M16 14.3h4.5"
          />
          <path
            v-else-if="icon === 'captions'"
            d="M10.5 10.4a2 2 0 1 0 0 3.2M16.5 10.4a2 2 0 1 0 0 3.2"
          />
          <template v-else>
            <circle cx="8.5" cy="9.8" r="1.5" />
            <path d="M4 16.5l4.5-4 3.5 3 3-2.5 5 4" />
          </template>
        </svg>
      </span>
      <h2
        class="drop-zone__copy tw-m-0 tw-font-display tw-text-xl tw-font-normal tw-text-ink-primary sm:tw-text-2xl"
      >
        {{ heading }}
      </h2>
      <!-- The hint keeps its space, so nothing moves while a notice covers it. -->
      <div class="drop-zone__copy tw-mt-1 tw-grid tw-text-sm">
        <p
          class="tw-col-start-1 tw-row-start-1 tw-m-0 tw-text-ink-muted"
          :class="{ 'tw-invisible': notice }"
        >
          {{ hint }}
        </p>
        <p
          class="tw-col-start-1 tw-row-start-1 tw-m-0 tw-font-medium tw-text-ink-primary"
          aria-live="polite"
        >
          {{ notice }}
        </p>
      </div>
      <button
        type="button"
        class="drop-zone__pick tw-mt-3 tw-inline-flex tw-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border-0 tw-bg-ink-primary tw-px-5 tw-text-sm tw-font-semibold tw-text-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo enabled:hover:-tw-translate-y-px enabled:active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent disabled:tw-opacity-60 motion-reduce:tw-transition-none motion-reduce:enabled:hover:tw-translate-y-0 motion-reduce:enabled:active:tw-scale-100"
        v-bind="{ [FOCUS_PREFERRED_ATTR]: '' }"
        :disabled="busy"
        :aria-busy="busy"
        :aria-describedby="error ? errorId : undefined"
        :data-testid="`${testId}-pick`"
        @click="input?.click()"
      >
        <svg
          viewBox="0 0 24 24"
          class="tw-size-4"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19.5h14" />
        </svg>
        {{ busy ? 'Uploading...' : buttonLabel }}
      </button>
      <input
        ref="input"
        type="file"
        class="tw-sr-only"
        tabindex="-1"
        :accept="accept"
        :aria-label="buttonLabel"
        :data-testid="`${testId}-input`"
        @change="emit('pick', $event)"
      />
      <p
        v-if="error"
        :id="errorId"
        role="alert"
        class="tw-m-0 tw-mt-3 tw-text-[0.8125rem] tw-font-medium tw-text-accent-text"
        :data-testid="errorId"
      >
        {{ error }}
      </p>
      <p v-else-if="!condensed" class="tw-m-0 tw-mt-3 tw-text-[0.8125rem] tw-text-ink-muted">
        {{ limits }}
      </p>
    </div>
  </div>
</template>

<style scoped>
/*
 * A short phone has room for the card and the button, not the copy as well: the card already says
 * what went wrong. Below this height the copy would push the button out of its frame, then under the card.
 */
@media (max-width: 639.98px) and (max-height: 799px) {
  .drop-zone--condensed .drop-zone__frame,
  .drop-zone--condensed .drop-zone__copy {
    display: none;
  }

  /* The spacing around what is hidden goes too: at 320px it was enough to reach the card. */
  .drop-zone--condensed {
    padding-block: 0;
  }

  .drop-zone--condensed .drop-zone__pick {
    margin-top: 0;
  }
}
</style>
