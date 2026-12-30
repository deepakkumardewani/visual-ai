<script setup lang="ts">
/** Floating action bar of select mode: count plus bulk actions, clear of the player (M14). */
import { onBeforeUnmount, onMounted, ref } from 'vue';

const ACTION_BAR_OFFSET_VAR = '--tw-action-bar-offset';
/** Bar height plus its gap, so a toast lands above the bar. */
const ACTION_BAR_OFFSET = '4.25rem';

defineProps<{
  count: number;
  /** Every selected item is already a favorite, so the action turns it off. */
  allFavorite: boolean;
  isBusy: boolean;
}>();

const emit = defineEmits<{
  download: [];
  favorite: [];
  delete: [];
  exit: [];
}>();

/** `actionClass` keeps a slotted button in step with the bar's own. */
defineSlots<{ collections?: (bar: { actionClass: string[] }) => unknown }>();

const toolbar = ref<HTMLElement | null>(null);
defineExpose({ hasFocus: () => toolbar.value?.contains(document.activeElement) ?? false });

onMounted(() =>
  document.documentElement.style.setProperty(ACTION_BAR_OFFSET_VAR, ACTION_BAR_OFFSET),
);
onBeforeUnmount(() => document.documentElement.style.removeProperty(ACTION_BAR_OFFSET_VAR));

const ACTION_CLASS =
  "bulk-action tw-relative tw-isolate tw-inline-flex tw-h-11 tw-min-w-11 tw-items-center tw-justify-center tw-gap-1.5 tw-rounded-full tw-border-0 tw-px-3 tw-text-sm tw-font-semibold tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-canvas/15 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] enabled:hover:before:tw-opacity-100 enabled:active:tw-scale-[0.96] disabled:tw-cursor-not-allowed disabled:tw-opacity-50 motion-reduce:tw-transition-none motion-reduce:before:tw-duration-fast motion-reduce:enabled:active:tw-scale-100 md:tw-h-9";
const PLAIN_CLASS = 'tw-bg-transparent tw-text-canvas';
</script>

<template>
  <!-- The rail centres the bar without a transform, so M14 owns the transform alone. -->
  <div
    class="tw-pointer-events-none tw-fixed tw-inset-x-0 tw-bottom-[calc(var(--tw-player-offset)+theme(spacing.4))] tw-z-40 tw-flex tw-justify-center tw-px-3"
  >
    <div
      ref="toolbar"
      role="toolbar"
      :aria-label="`${count} selected`"
      data-testid="library-bulk-bar"
      class="tw-pointer-events-auto tw-flex tw-items-center tw-gap-1 tw-whitespace-nowrap tw-rounded-full tw-bg-ink-primary tw-p-1.5 tw-pl-4 tw-text-canvas tw-shadow-elevated md:tw-gap-1.5"
    >
      <b
        class="tw-mr-1 tw-text-[0.9375rem] tw-font-semibold tw-tabular-nums md:tw-mr-2"
        aria-live="polite"
        data-testid="library-bulk-count"
        >{{ count }} <span class="bulk-count-word">selected</span></b
      >
      <button
        type="button"
        :class="[ACTION_CLASS, PLAIN_CLASS]"
        :disabled="isBusy"
        aria-label="Download selected"
        data-testid="library-bulk-download"
        @click="emit('download')"
      >
        <svg
          class="tw-size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 4.5v10M7.5 10.5 12 15l4.5-4.5M5 19.5h14" />
        </svg>
        <span class="tw-hidden md:tw-inline">Download</span>
      </button>
      <button
        type="button"
        :class="[ACTION_CLASS, PLAIN_CLASS]"
        :disabled="isBusy"
        :aria-label="allFavorite ? 'Unfavorite selected' : 'Favorite selected'"
        data-testid="library-bulk-favorite"
        @click="emit('favorite')"
      >
        <svg
          class="tw-size-4"
          viewBox="0 0 24 24"
          :fill="allFavorite ? 'currentColor' : 'none'"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path
            d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z"
          />
        </svg>
        <span class="tw-hidden md:tw-inline">{{ allFavorite ? 'Unfavorite' : 'Favorite' }}</span>
      </button>
      <slot name="collections" :action-class="[ACTION_CLASS, PLAIN_CLASS]" />
      <span aria-hidden="true" class="tw-mx-0.5 tw-h-5 tw-w-px tw-bg-canvas/20 md:tw-mx-1" />
      <button
        type="button"
        class="tw-bg-accent tw-text-on-accent"
        :class="ACTION_CLASS"
        :disabled="isBusy"
        aria-label="Delete selected"
        aria-haspopup="dialog"
        data-testid="library-bulk-delete"
        @click="emit('delete')"
      >
        <svg
          class="tw-size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7" />
        </svg>
        <span class="tw-hidden md:tw-inline">Delete</span>
      </button>
      <button
        type="button"
        :class="[ACTION_CLASS, PLAIN_CLASS]"
        aria-label="Exit select mode"
        data-testid="library-bulk-exit"
        @click="emit('exit')"
      >
        <svg
          class="tw-size-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Deep, so the slotted album button gets the same ring. */
[role='toolbar'] :deep(.bulk-action:focus-visible) {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 2px;
}

/* Five 44px targets leave room for the number alone on the narrowest phones; the word is still read out. */
@media (max-width: 22.5rem) {
  .bulk-count-word {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
}
</style>
