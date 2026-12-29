<script setup lang="ts">
/** A whole number in pixels: typed, stepped with the buttons (M14) or with the arrow keys. */
import { ref, useId, watch } from 'vue';

const BUTTON_CLASS =
  'tw-grid tw-size-11 tw-shrink-0 tw-place-items-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-text-ink-primary active:tw-scale-90 aria-disabled:tw-cursor-not-allowed aria-disabled:tw-opacity-40 aria-disabled:hover:tw-text-ink-muted aria-disabled:active:tw-scale-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100';

const props = defineProps<{
  label: string;
  min: number;
  max: number;
  step: number;
  testId: string;
}>();

const value = defineModel<number>({ required: true });
const inputId = useId();
/** What is in the field: it may be empty or out of range while someone is typing. */
const draft = ref(String(value.value));

const clamp = (next: number) => Math.min(props.max, Math.max(props.min, Math.round(next)));

watch(value, (next) => {
  if (Number(draft.value) !== next) draft.value = String(next);
});

function onInput(event: Event) {
  draft.value = (event.target as HTMLInputElement).value;
  const typed = Number(draft.value);
  if (draft.value.trim() && Number.isInteger(typed) && clamp(typed) === typed) value.value = typed;
}

/** Leaving the field settles it on a size the tool accepts. */
function settle() {
  const typed = Number(draft.value);
  if (draft.value.trim() && Number.isFinite(typed)) value.value = clamp(typed);
  draft.value = String(value.value);
}

function nudge(direction: 1 | -1) {
  value.value = clamp(value.value + direction * props.step);
  draft.value = String(value.value);
}
</script>

<template>
  <div>
    <label
      :for="inputId"
      class="tw-mb-1.5 tw-block tw-text-[0.78125rem] tw-font-semibold tw-text-ink-muted"
      >{{ label }}</label
    >
    <div
      class="tw-inline-flex tw-h-11 tw-items-center tw-rounded-xl tw-border tw-border-solid tw-border-border tw-bg-canvas focus-within:tw-outline focus-within:tw-outline-2 focus-within:tw-outline-offset-2 focus-within:tw-outline-accent hover:tw-border-ink-faint"
    >
      <button
        type="button"
        tabindex="-1"
        :aria-label="`Smaller ${label.toLowerCase()}`"
        :aria-disabled="value <= min || undefined"
        :class="BUTTON_CLASS"
        :data-testid="`${testId}-down`"
        @click="nudge(-1)"
      >
        <svg
          viewBox="0 0 24 24"
          class="tw-size-4"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7 10l5 5 5-5" />
        </svg>
      </button>
      <input
        :id="inputId"
        :value="draft"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        role="spinbutton"
        :aria-valuenow="value"
        :aria-valuemin="min"
        :aria-valuemax="max"
        :aria-valuetext="`${value} pixels`"
        :data-testid="testId"
        class="tw-h-11 tw-w-11 tw-border-0 tw-bg-transparent tw-p-0 tw-text-center tw-text-[0.9375rem] tw-font-semibold tw-tabular-nums tw-text-ink-primary focus:tw-outline-none"
        @input="onInput"
        @change="settle"
        @blur="settle"
        @keydown.up.prevent="nudge(1)"
        @keydown.down.prevent="nudge(-1)"
      />
      <button
        type="button"
        tabindex="-1"
        :aria-label="`Larger ${label.toLowerCase()}`"
        :aria-disabled="value >= max || undefined"
        :class="BUTTON_CLASS"
        :data-testid="`${testId}-up`"
        @click="nudge(1)"
      >
        <svg
          viewBox="0 0 24 24"
          class="tw-size-4"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7 14l5-5 5 5" />
        </svg>
      </button>
    </div>
  </div>
</template>
