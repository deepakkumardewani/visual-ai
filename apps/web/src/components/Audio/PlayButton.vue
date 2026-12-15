<script setup lang="ts">
import { computed } from 'vue';

/** `surface` sits in cards and rows; `solid` is the player's ink disc (mockup .pp). */
export type PlayButtonVariant = 'surface' | 'solid';

const props = withDefaults(
  defineProps<{
    playing: boolean;
    /**
     * Fixed accessible name (e.g. "Play Night Drive", "Tap to play"): a toggle button whose state
     * is carried by aria-pressed. Without it the name itself is the state ("Play" / "Pause"), so
     * aria-pressed is omitted rather than announcing the state twice.
     */
    label?: string;
    variant?: PlayButtonVariant;
  }>(),
  { label: undefined, variant: 'surface' },
);

defineEmits<{ toggle: [] }>();

const VARIANT_CLASSES: Record<PlayButtonVariant, string> = {
  surface: 'tw-bg-surface-3 tw-text-ink-primary',
  solid: 'tw-bg-ink-primary tw-text-canvas tw-shadow-sm',
};

const accessibleName = computed(() => props.label ?? (props.playing ? 'Pause' : 'Play'));
const ariaPressed = computed(() => (props.label ? props.playing : undefined));
</script>

<template>
  <button
    type="button"
    data-testid="play-button"
    :data-state="playing ? 'playing' : 'paused'"
    :aria-label="accessibleName"
    :aria-pressed="ariaPressed"
    class="tw-inline-flex tw-size-11 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-scale-105 active:tw-scale-[0.93] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:tw-scale-100 motion-reduce:active:tw-scale-100"
    :class="VARIANT_CLASSES[variant]"
    @click="$emit('toggle')"
  >
    <svg viewBox="0 0 24 24" class="tw-size-[1.125rem]" fill="currentColor" aria-hidden="true">
      <path v-if="playing" d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" />
      <path v-else d="M8 5.5v13l10.5-6.5z" />
    </svg>
  </button>
</template>
