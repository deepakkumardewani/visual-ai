<script setup lang="ts">
/** The select-mode checkbox of a row or print. The list turns its click into a selection. */
defineProps<{
  title: string;
  selected: boolean;
  /** Sits on a photo. */ onImage?: boolean;
}>();
</script>

<template>
  <button
    type="button"
    role="checkbox"
    :aria-checked="selected"
    :aria-label="`Select ${title}`"
    data-testid="library-select-check"
    class="tw-relative tw-grid tw-size-6 tw-flex-none tw-place-items-center tw-rounded-full tw-border-0 tw-p-0 tw-ring-inset tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:-tw-inset-2.5 before:tw-content-[''] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-90 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
    :class="
      selected
        ? 'tw-bg-accent tw-text-on-accent'
        : onImage
          ? 'tw-bg-[rgb(var(--tw-scrim)/0.55)] tw-ring-2 tw-ring-[rgb(var(--tw-on-scrim))]'
          : 'tw-bg-canvas tw-ring-2 tw-ring-hairline hover:tw-ring-ink-muted'
    "
  >
    <svg
      class="tw-size-3.5 tw-transition-[transform,opacity] tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-scale-100 motion-reduce:tw-transition-opacity motion-reduce:tw-duration-fast motion-reduce:tw-ease-studio-out-expo"
      :class="selected ? 'tw-scale-100 tw-opacity-100' : 'tw-scale-[0.4] tw-opacity-0'"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  </button>
</template>
