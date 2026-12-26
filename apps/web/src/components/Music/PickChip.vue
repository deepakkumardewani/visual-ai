<script setup lang="ts">
/** One toggle chip of the Music palette. Its width never changes with selection, so rows never reflow. */
import type { PickTint } from '@/components/Music/musicPicks';

const props = defineProps<{
  label: string;
  selected: boolean;
  tint?: PickTint;
  /** Why the chip cannot be picked now; it stays focusable so the reason is reachable. */
  blockedReason?: string;
}>();

const emit = defineEmits<{ toggle: [] }>();

function onClick() {
  if (props.blockedReason) return;
  emit('toggle');
}
</script>

<template>
  <button
    type="button"
    data-testid="music-chip"
    :aria-pressed="selected"
    :aria-disabled="blockedReason ? true : undefined"
    :title="blockedReason"
    class="tw-group/chip tw-relative tw-isolate tw-inline-flex tw-h-[1.875rem] tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-text-[0.8125rem] tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-base before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:tw-inset-x-0 after:-tw-inset-y-1 after:tw-content-[''] hover:tw-text-ink-primary hover:before:tw-opacity-100 active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-disabled:tw-cursor-not-allowed aria-disabled:tw-opacity-40 aria-disabled:hover:before:tw-opacity-0 aria-disabled:active:tw-scale-100 aria-pressed:tw-text-ink-primary aria-pressed:tw-ring-accent aria-pressed:before:tw-bg-accent-subtle aria-pressed:before:tw-opacity-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast"
    :class="tint ? 'tw-pl-2.5 tw-pr-3' : 'tw-px-[1.125rem]'"
    @click="onClick"
  >
    <!-- Without a swatch the check sits in the side padding, so the label stays centred. -->
    <span
      class="tw-grid tw-size-3.5 tw-shrink-0 tw-place-items-center"
      :class="{ 'tw-absolute tw-left-1 tw-top-1/2 -tw-translate-y-1/2': !tint }"
      aria-hidden="true"
    >
      <span
        v-if="tint"
        class="swatch tw-col-start-1 tw-row-start-1 tw-size-3.5 tw-rounded-full"
        :class="`swatch--${tint}`"
      />
      <svg
        class="check tw-col-start-1 tw-row-start-1"
        :class="tint ? 'check--on-swatch tw-size-2.5' : 'tw-size-3 tw-text-accent'"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        :stroke-width="tint ? 4 : 2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
    <span
      class="label tw-tabular-nums group-aria-pressed/chip:tw-font-semibold"
      :class="{ 'label--beside-check': !tint }"
      :data-label="label"
      >{{ label }}</span
    >
  </button>
</template>

<style scoped lang="scss">
@each $tint in copper, gold, ember, umber {
  .swatch--#{$tint} {
    background-color: rgb(var(--tw-cover-#{$tint}));
  }
}

/* Reserves the semibold width so selecting never nudges the neighbours. */
.label {
  display: inline-grid;

  &::after {
    content: attr(data-label) / '';
    height: 0;
    overflow: hidden;
    visibility: hidden;
    font-weight: 600;
  }
}

/* Makes room for the check inside the side padding; a transform, so the chip keeps its width. */
.label--beside-check {
  transition: transform var(--tw-duration-base) var(--tw-ease-out-expo);

  [aria-pressed='true'] > & {
    transform: translateX(0.3125rem);
  }
}

/* music-studio M18: the swatch grows to hold the check, which pops in on select and out on deselect. */
.swatch {
  transform: scale(0.72);
  transition: transform var(--tw-duration-base) var(--tw-ease-out-expo);
}

.check--on-swatch {
  color: rgb(var(--tw-on-accent));
}

.check {
  opacity: 0;
  transform: scale(0.4);
  transition:
    transform var(--tw-duration-base) var(--tw-ease-out-expo),
    opacity var(--tw-duration-base) var(--tw-ease-out-expo);
}

[aria-pressed='true'] :is(.check, .swatch) {
  opacity: 1;
  transform: none;
}

@media (prefers-reduced-motion: reduce) {
  .swatch,
  .label--beside-check {
    transition: none;
  }

  .check {
    transform: none;
    transition: opacity 150ms var(--tw-ease-out-expo);
  }
}
</style>
