<script setup lang="ts">
/** "Favorites" filter pill: the check mark and aria-pressed show it is on, not colour alone (M11). */
const isOn = defineModel<boolean>({ required: true });
</script>

<template>
  <button
    type="button"
    :aria-pressed="isOn"
    data-testid="library-favorites-filter"
    class="tw-group/fav tw-relative tw-isolate tw-inline-flex tw-h-10 tw-flex-none tw-items-center tw-gap-1.5 tw-overflow-hidden tw-rounded-full tw-border-0 tw-bg-transparent tw-px-3 tw-text-sm tw-font-medium tw-text-ink-primary tw-ring-inset tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent active:tw-scale-95 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
    :class="
      isOn ? 'tw-ring-2 tw-ring-accent' : 'tw-ring-1 tw-ring-hairline hover:tw-ring-ink-muted'
    "
    @click="isOn = !isOn"
  >
    <span
      aria-hidden="true"
      class="-tw-z-10 tw-absolute tw-inset-0 tw-bg-accent/15 tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      :class="isOn ? 'tw-opacity-100' : 'tw-opacity-0'"
    />
    <svg
      v-if="isOn"
      class="favorites-check tw-size-3.5"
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
    Favorites
  </button>
</template>

<style scoped>
.favorites-check {
  animation: favorites-check var(--tw-duration-base) var(--tw-ease-out-expo) both;
}

@keyframes favorites-check {
  from {
    opacity: 0;
    transform: scale(0.4);
  }
}

@media (prefers-reduced-motion: reduce) {
  .favorites-check {
    animation: favorites-check-fade 150ms linear both;
  }

  @keyframes favorites-check-fade {
    from {
      opacity: 0;
    }
  }
}
</style>
