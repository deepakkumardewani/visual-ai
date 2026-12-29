<script setup lang="ts">
import { computed } from 'vue';

import { NO_CHARGE_SENTENCE } from '@/composables/useMediaJob';

const RETRY_LABEL = 'Try again';

const props = withDefaults(
  defineProps<{
    /** What happened, in plain words. */
    message: string;
    /** The failure cost nothing; the no-charge sentence is shown once even if `message` has it. */
    noCharge?: boolean;
    /** The single next step; empty when the surface around the card already offers it. */
    actionLabel?: string;
    /** Optional second, quieter step (e.g. "Edit prompt"); omitted by default. */
    secondaryLabel?: string;
    heading?: string;
  }>(),
  {
    noCharge: true,
    actionLabel: RETRY_LABEL,
    secondaryLabel: '',
    heading: 'That one didn’t finish.',
  },
);

defineEmits<{ action: []; secondary: [] }>();

const showNoChargeLine = computed(
  () => props.noCharge && !props.message.includes(NO_CHARGE_SENTENCE),
);
// The circular-arrow icon only reads right on a retry; "Dismiss" and friends stay text-only.
const isRetry = computed(() => props.actionLabel === RETRY_LABEL);
</script>

<template>
  <section
    role="alert"
    data-testid="studio-error-state"
    class="error-arrive tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-3.5 tw-rounded-2xl tw-bg-canvas tw-p-4 tw-ring-1 tw-ring-inset tw-ring-accent/50"
  >
    <svg
      class="tw-mt-0.5 tw-size-[1.375rem] tw-text-accent"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.8v5" />
      <circle cx="12" cy="16.2" r=".9" fill="currentColor" />
    </svg>
    <div class="tw-min-w-0">
      <h3 class="tw-m-0 tw-text-[0.96875rem] tw-font-semibold tw-text-ink-primary">
        {{ heading }}
      </h3>
      <p class="tw-m-0 tw-mt-0.5 tw-text-sm tw-text-ink">
        {{ message }}
        <template v-if="showNoChargeLine">{{ NO_CHARGE_SENTENCE }}</template>
      </p>
      <div v-if="actionLabel || secondaryLabel" class="tw-mt-3 tw-flex tw-flex-wrap tw-gap-2">
        <button
          v-if="actionLabel"
          type="button"
          data-testid="studio-error-action"
          class="tw-inline-flex tw-h-11 tw-min-w-max tw-items-center tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-ink-primary tw-px-4 tw-text-sm tw-font-semibold tw-text-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:-tw-translate-y-px active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:tw-translate-y-0 motion-reduce:active:tw-scale-100"
          @click="$emit('action')"
        >
          <svg
            v-if="isRetry"
            class="tw-size-4 tw-shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
            <path d="M4.5 4v4h4" />
          </svg>
          {{ actionLabel }}
        </button>
        <button
          v-if="secondaryLabel"
          type="button"
          data-testid="studio-error-secondary"
          class="tw-relative tw-isolate tw-inline-flex tw-h-11 tw-min-w-max tw-items-center tw-gap-2 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-px-4 tw-text-sm tw-font-semibold tw-text-ink-primary tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.97] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
          @click="$emit('secondary')"
        >
          <svg
            class="tw-size-4 tw-shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z" />
            <path d="M13.5 7l3 3" />
          </svg>
          {{ secondaryLabel }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
/* M14: the card arrives when a job fails. */
@keyframes error-arrive {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}

@keyframes error-fade {
  from {
    opacity: 0;
  }
}

.error-arrive {
  animation: error-arrive var(--tw-duration-slow) var(--tw-ease-out-expo) both;
}

@media (prefers-reduced-motion: reduce) {
  // 150ms mirrors MOTION_REDUCED_FADE_MS: the reduced-motion fallback is a short opacity fade.
  .error-arrive {
    animation: error-fade 150ms var(--tw-ease-out-expo) both;
  }
}
</style>
