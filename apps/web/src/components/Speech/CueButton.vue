<script setup lang="ts">
/** One cue in the script toolbar. It never takes focus on click, so the caret stays in the script. */
withDefaults(defineProps<{ label: string; expanded?: boolean }>(), { expanded: undefined });
</script>

<template>
  <button
    type="button"
    :aria-expanded="expanded"
    class="tw-relative tw-isolate tw-inline-flex tw-h-7 tw-shrink-0 tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-chip tw-border-0 tw-bg-transparent tw-px-2 tw-text-[0.8125rem] tw-font-medium tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:tw-inset-x-0 after:-tw-inset-y-2 after:tw-content-[''] hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-1 focus-visible:tw-outline-accent aria-expanded:tw-text-ink-primary aria-expanded:before:tw-opacity-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
    @mousedown.prevent
  >
    {{ label }}
    <slot />
  </button>
</template>
