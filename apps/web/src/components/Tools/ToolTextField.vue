<script setup lang="ts">
/** One line of text with its count; says what is wrong under the field. */
import { useId } from 'vue';

defineProps<{
  label: string;
  placeholder: string;
  maxlength: number;
  error?: string;
  testId: string;
}>();

const text = defineModel<string>({ required: true });
const inputId = useId();
</script>

<template>
  <div class="tw-min-w-0">
    <div class="tw-mb-1.5 tw-flex tw-items-baseline tw-justify-between tw-gap-3 tw-text-ink-muted">
      <label :for="inputId" class="tw-text-[0.78125rem] tw-font-semibold">{{ label }}</label>
      <span class="tw-text-xs tw-tabular-nums">{{ text.length }}/{{ maxlength }}</span>
    </div>
    <div class="tw-relative">
      <svg
        class="tw-pointer-events-none tw-absolute tw-left-3.5 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-ink-muted"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M5 7V5h14v2M12 5v14M9 19h6" />
      </svg>
      <input
        :id="inputId"
        v-model="text"
        type="text"
        autocomplete="off"
        :placeholder="placeholder"
        :maxlength="maxlength"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? `${inputId}-error` : undefined"
        :data-testid="testId"
        class="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-solid tw-bg-canvas tw-pl-10 tw-pr-3.5 tw-text-[0.90625rem] tw-text-ink-primary placeholder:tw-text-ink-muted hover:tw-border-ink-faint focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        :class="error ? 'tw-border-accent' : 'tw-border-border'"
      />
    </div>
    <p
      v-if="error"
      :id="`${inputId}-error`"
      role="alert"
      class="tw-m-0 tw-mt-1.5 tw-text-[0.78125rem] tw-text-accent-text"
      :data-testid="`${testId}-error`"
    >
      {{ error }}
    </p>
  </div>
</template>
