<script setup lang="ts">
/** Search field of the library. The debounce lives in `useLibraryFilters`; this is the control. */
import { useMediaQuery } from '@vueuse/core';
import { ref, useId } from 'vue';

/** Beside the filter, sort and select controls a phone has room for one word, not the full hint. */
const PHONE_QUERY = '(max-width: 639px)';
const PHONE_PLACEHOLDER = 'Search';

defineProps<{ label: string; placeholder: string }>();
const search = defineModel<string>({ required: true });

const input = ref<HTMLInputElement | null>(null);
const inputId = useId();
const isPhone = useMediaQuery(PHONE_QUERY);

function focus() {
  input.value?.focus();
}

/** The clear button leaves with the text, so focus goes back to the field. */
function clear() {
  search.value = '';
  focus();
}

defineExpose({ focus });
</script>

<template>
  <span class="tw-relative tw-block tw-min-w-0">
    <label :for="inputId" class="tw-sr-only">{{ label }}</label>
    <svg
      class="tw-pointer-events-none tw-absolute tw-left-3.5 tw-top-1/2 tw-size-4 -tw-translate-y-1/2 tw-text-ink-muted"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
    <input
      :id="inputId"
      ref="input"
      v-model="search"
      type="search"
      data-testid="library-search"
      :placeholder="isPhone ? PHONE_PLACEHOLDER : placeholder"
      autocomplete="off"
      class="tw-h-10 tw-w-full tw-rounded-full tw-border-0 tw-bg-canvas tw-pl-10 tw-pr-10 tw-text-sm tw-text-ink-primary tw-ring-inset placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent [&::-webkit-search-cancel-button]:tw-hidden"
      :class="
        search ? 'tw-ring-2 tw-ring-accent' : 'tw-ring-1 tw-ring-hairline hover:tw-ring-ink-muted'
      "
    />
    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      leave-active-class="tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
      leave-to-class="tw-opacity-0"
    >
      <span v-if="search" class="tw-absolute tw-right-2 tw-top-1/2 -tw-translate-y-1/2">
        <button
          type="button"
          class="tw-relative tw-grid tw-size-6 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-surface-2 tw-p-0 tw-text-ink-muted tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:-tw-inset-2 before:tw-content-[''] hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
          aria-label="Clear search"
          data-testid="library-search-clear"
          @click="clear"
        >
          <svg
            class="tw-size-3"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </span>
    </Transition>
  </span>
</template>
