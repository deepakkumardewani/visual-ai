<script setup lang="ts">
/**
 * One value of the edit (fade, volume, speed) with a range under it. The number follows the drag,
 * but only the finished drag or key press is emitted, so each change is one undo step.
 */
import { computed, ref } from 'vue';

import RangeRail from './RangeRail.vue';

const props = defineProps<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ change: [value: number]; undo: []; redo: [] }>();

const draft = ref<number | null>(null);
/** Browsers fire `change` on every repeat of a held arrow key; those wait for the key to lift. */
let isKeyHeld = false;

const shown = computed(() => draft.value ?? props.value);
/** Clamped: a fade made from a long selection can be longer than the slider reaches. */
const ratio = computed(() => {
  if (props.max <= props.min) return 0;
  return Math.min(Math.max((shown.value - props.min) / (props.max - props.min), 0), 1);
});

function onInput(event: Event) {
  draft.value = (event.target as HTMLInputElement).valueAsNumber;
}

function commit() {
  const next = draft.value;
  draft.value = null;
  if (next !== null && next !== props.value) emit('change', next);
}

function onChange() {
  if (!isKeyHeld) commit();
}

function onKeyRelease() {
  isKeyHeld = false;
  commit();
}

/** The editor leaves undo keys to focused inputs, and a range has no undo of its own. */
function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (event.shiftKey) emit('redo');
    else emit('undo');
    return;
  }
  isKeyHeld = true;
}
</script>

<template>
  <label
    class="tw-block tw-min-w-0 tw-rounded-card tw-px-3.5 tw-pt-3 tw-ring-1 tw-ring-inset tw-ring-hairline has-[:focus-visible]:tw-outline has-[:focus-visible]:tw-outline-2 has-[:focus-visible]:tw-outline-offset-2 has-[:focus-visible]:tw-outline-accent"
    :class="{ 'tw-opacity-50': disabled }"
  >
    <span class="tw-block tw-text-xs tw-text-ink-muted">{{ label }}</span>
    <span
      class="tw-block tw-text-xl tw-font-semibold tw-tabular-nums tw-leading-snug tw-text-ink-primary"
      data-testid="edit-tile-value"
      >{{ format(shown) }}</span
    >
    <span class="tw-group tw-relative -tw-mt-1.5 tw-block tw-h-11">
      <RangeRail :ratio="ratio" />
      <input
        type="range"
        :min="min"
        :max="max"
        :step="step"
        :value="shown"
        :disabled="disabled"
        :aria-label="label"
        :aria-valuetext="format(shown)"
        class="tw-absolute tw-inset-0 tw-m-0 tw-size-full tw-cursor-pointer tw-touch-pan-y tw-appearance-none tw-bg-transparent tw-opacity-0 focus-visible:tw-outline-none disabled:tw-cursor-not-allowed"
        @input="onInput"
        @change="onChange"
        @keydown="onKeydown"
        @keyup="onKeyRelease"
        @blur="onKeyRelease"
      />
    </span>
  </label>
</template>
