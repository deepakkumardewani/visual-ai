<script lang="ts">
export interface SketchModelOption {
  id: string;
  title: string;
  creditCost?: number;
}
</script>

<script setup lang="ts">
/** Strength, style and model: in the style popover from 1024px, in the settings sheet below it. */
import { computed, useId } from 'vue';

import { STYLE_PRESETS, type StyleId } from '@visual-ai/shared';

import { formatCredits } from '@/utils/creditCopy';

import { SKETCH_STRENGTHS } from './sketchStrength';
import ToolSlider from './ToolSlider.vue';

const NO_STYLE: StyleId = 'none';

defineProps<{ models: readonly SketchModelOption[] }>();

const strength = defineModel<number>('strength', { required: true });
const styleId = defineModel<StyleId>('styleId', { required: true });
const modelId = defineModel<string>('modelId', { required: true });

// Radios in the popover and the sheet must not join one group.
const groupId = useId();
const strengthLabel = computed(() => SKETCH_STRENGTHS[strength.value]?.label);

function hideBrokenThumb(event: Event) {
  (event.currentTarget as HTMLImageElement).hidden = true;
}
</script>

<template>
  <div class="tw-flex tw-flex-col tw-gap-5" data-testid="sketch-settings">
    <ToolSlider
      v-model="strength"
      label="Stay close to the sketch"
      :min="0"
      :max="SKETCH_STRENGTHS.length - 1"
      :step="1"
      :value-label="strengthLabel"
      test-id="sketch-strength"
    />

    <fieldset class="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
      <legend class="tw-mb-2 tw-p-0 tw-text-[0.8125rem] tw-text-ink-muted">Style</legend>
      <div class="tw-grid tw-grid-cols-4 tw-gap-x-2 tw-gap-y-2.5">
        <label
          v-for="preset in STYLE_PRESETS"
          :key="preset.id"
          class="tw-group/style tw-min-w-0 tw-cursor-pointer"
        >
          <input
            v-model="styleId"
            type="radio"
            :name="`${groupId}-style`"
            :value="preset.id"
            class="tw-peer tw-sr-only"
            :data-testid="`sketch-style-${preset.id}`"
          />
          <span
            class="tw-relative tw-grid tw-aspect-square tw-place-items-center tw-overflow-hidden tw-rounded-xl tw-bg-surface-2 tw-text-ink-muted tw-ring-1 tw-ring-inset tw-ring-hairline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo group-hover/style:tw-scale-[1.03] group-active/style:tw-scale-[0.97] peer-checked:tw-ring-0 peer-checked:tw-outline peer-checked:tw-outline-2 peer-checked:tw-outline-accent peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:tw-outline-offset-[0.1875rem] peer-focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:group-hover/style:tw-scale-100 motion-reduce:group-active/style:tw-scale-100"
          >
            <svg
              v-if="preset.id === NO_STYLE"
              viewBox="0 0 24 24"
              class="tw-size-5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="8" />
              <path d="M6.5 17.5l11-11" />
            </svg>
            <img
              v-else
              :src="`/styles/${preset.id}.webp`"
              alt=""
              class="tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-cover"
              @error="hideBrokenThumb"
            />
          </span>
          <span
            class="tw-mt-1 tw-line-clamp-2 tw-text-center tw-text-xs tw-text-ink-muted peer-checked:tw-font-semibold peer-checked:tw-text-ink-primary"
            :title="preset.label"
            >{{ preset.label }}</span
          >
        </label>
      </div>
    </fieldset>

    <fieldset class="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0" data-testid="sketch-model">
      <legend class="tw-mb-1 tw-p-0 tw-text-[0.8125rem] tw-text-ink-muted">Model</legend>
      <label v-for="model in models" :key="model.id" class="tw-block tw-cursor-pointer">
        <input
          v-model="modelId"
          type="radio"
          :name="`${groupId}-model`"
          :value="model.id"
          class="tw-peer tw-sr-only"
          :aria-label="model.title"
        />
        <span
          class="tw-group/model tw-flex tw-h-11 tw-items-center tw-justify-between tw-gap-3 tw-rounded-xl tw-px-3 tw-text-sm tw-text-ink hover:tw-bg-surface-2 peer-checked:tw-bg-accent-subtle peer-checked:tw-font-semibold peer-checked:tw-text-ink-primary peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:-tw-outline-offset-2 peer-focus-visible:tw-outline-accent"
        >
          {{ model.title }}
          <span class="tw-text-[0.8125rem] tw-font-normal tw-tabular-nums tw-text-ink-muted">
            {{ formatCredits(model.creditCost ?? 1) }}
          </span>
        </span>
      </label>
    </fieldset>
  </div>
</template>
