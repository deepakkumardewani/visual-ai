<script setup lang="ts">
/**
 * Icon button in the lyrics header: undo, redo, expand, collapse. It uses `aria-disabled` rather
 * than `disabled`, because pressing Undo for the last step would otherwise drop keyboard focus.
 */
const props = withDefaults(
  defineProps<{
    label: string;
    path: string;
    disabled?: boolean;
    turned?: boolean;
  }>(),
  {
    disabled: false,
    turned: false,
  },
);
const emit = defineEmits<{ click: [] }>();

function press() {
  if (!props.disabled) emit('click');
}
</script>

<template>
  <button
    type="button"
    :aria-label="label"
    :title="label"
    :aria-disabled="disabled || undefined"
    :class="
      disabled
        ? 'tw-cursor-not-allowed tw-opacity-40'
        : 'hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-[0.97] motion-reduce:active:tw-scale-100'
    "
    class="tw-relative tw-isolate tw-inline-flex tw-size-9 tw-shrink-0 max-sm:tw-w-7 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-ink tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-full before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:tw-inset-0 after:tw-content-[''] max-md:after:-tw-inset-y-1 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:before:tw-duration-fast"
    @click="press"
  >
    <svg
      class="tw-size-[1.125rem] tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-transition-none"
      :class="{ 'tw-rotate-180': turned }"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path :d="path" />
    </svg>
  </button>
</template>
