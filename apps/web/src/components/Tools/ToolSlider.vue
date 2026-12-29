<script setup lang="ts">
/** A labelled percentage slider: the native range input does the work, the track is drawn (M4). */
import { computed, useId } from 'vue';

const PERCENT = 100;

const props = defineProps<{
  label: string;
  min: number;
  max: number;
  step: number;
  testId: string;
  /** Words for the value where a percentage says nothing, e.g. "Balanced". */
  valueLabel?: string;
}>();

const value = defineModel<number>({ required: true });
const inputId = useId();

const share = computed(() => (value.value - props.min) / (props.max - props.min));
const valueText = computed(() => props.valueLabel ?? `${Math.round(value.value * PERCENT)}%`);
</script>

<template>
  <div class="tw-min-w-0">
    <div class="tw-flex tw-items-baseline tw-justify-between tw-text-[0.8125rem]">
      <label :for="inputId" class="tw-text-ink-muted">{{ label }}</label>
      <span class="tw-font-semibold tw-tabular-nums tw-text-ink-primary">{{ valueText }}</span>
    </div>
    <div class="tw-group/slider tw-relative tw-h-9 max-lg:tw-h-11">
      <input
        :id="inputId"
        v-model.number="value"
        type="range"
        :min="min"
        :max="max"
        :step="step"
        :aria-valuetext="valueText"
        :data-testid="testId"
        class="tw-peer tw-absolute tw-inset-0 tw-z-10 tw-m-0 tw-h-full tw-w-full tw-cursor-pointer tw-opacity-0"
      />
      <span
        aria-hidden="true"
        class="tw-absolute tw-inset-x-0 tw-top-1/2 tw-h-1 -tw-translate-y-1/2 tw-overflow-hidden tw-rounded-full tw-bg-surface-3"
      >
        <span
          class="tw-block tw-h-full tw-origin-left tw-bg-accent"
          :style="{ transform: `scaleX(${share})` }"
        />
      </span>
      <span
        aria-hidden="true"
        class="tw-absolute tw-top-1/2 -tw-mt-[0.6875rem] tw-h-[1.375rem] tw-w-[1.375rem] tw-rounded-full tw-border-2 tw-border-solid tw-border-accent tw-bg-canvas tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo group-hover/slider:tw-scale-[1.12] group-active/slider:tw-scale-[1.22] peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:tw-outline-offset-2 peer-focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:group-hover/slider:tw-scale-100 motion-reduce:group-active/slider:tw-scale-100"
        :style="{ left: `calc(${share} * (100% - 1.375rem))` }"
      />
    </div>
  </div>
</template>
