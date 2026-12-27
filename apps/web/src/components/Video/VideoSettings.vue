<script setup lang="ts">
/** The shot's settings as one row of pills: model, resolution, length and frame shape. */
import {
  getModelDefinition,
  getVideoModelOptions,
  type VideoStudioModelKey,
} from '@visual-ai/shared';
import { computed, useId } from 'vue';

import RangeRail from '@/components/Audio/RangeRail.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import PillPopover from '@/components/Studio/PillPopover.vue';

const RESOLUTION_HINT: Record<string, string> = {
  '720p': 'Fast, good for drafts',
  '1080p': 'Sharper detail, same length',
};
const AUDIO_LENGTH_REASON = 'Set by your audio';
const OPTION_CLASS =
  "tw-relative tw-isolate tw-flex tw-min-h-11 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2.5 tw-py-2 tw-text-left tw-text-body-sm tw-font-medium tw-text-ink-primary tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-100 active:tw-scale-[0.985] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-duration-fast";

const props = withDefaults(
  defineProps<{
    modelKey: VideoStudioModelKey;
    provider?: string;
    /** An attached audio file sets the length, so the length pill has nothing to change. */
    audioDriven: boolean;
    /** A start image sets the frame shape. */
    fromImage?: boolean;
    modelExpanded?: boolean;
    /** First-run composer: keeps its model pill below 1024px, where the docked one uses the bar. */
    hero?: boolean;
  }>(),
  { provider: '', fromImage: false, modelExpanded: false, hero: false },
);

const emit = defineEmits<{ 'open-model': [] }>();

const durationSec = defineModel<number>('durationSec', { required: true });
const resolution = defineModel<string>('resolution', { required: true });

const sliderId = useId();
const options = computed(() => getVideoModelOptions(props.modelKey));
const modelLabel = computed(() => (options.value ? getModelDefinition(props.modelKey).label : ''));
const durationRatio = computed(() => {
  if (!options.value) return 0;
  const { min, max } = options.value.durationSec;
  return (durationSec.value - min) / (max - min);
});
const aspectLabel = computed(() => (props.fromImage ? 'From image' : '16:9'));

function chooseResolution(next: string, close: () => void) {
  resolution.value = next;
  close();
}
</script>

<template>
  <!-- Wrapped rows sit far enough apart that the pills' 46px tap areas never overlap. -->
  <div class="tw-flex tw-flex-wrap tw-gap-x-1.5 tw-gap-y-3" data-testid="video-settings">
    <PillButton
      name="Model"
      :label="modelLabel"
      :expanded="modelExpanded"
      :class="{ 'max-lg:tw-hidden': !hero }"
      @click="emit('open-model')"
    >
      <template #icon>
        <ProviderIcon :provider="provider" glyph="video" size="sm" class="!tw-size-4" />
      </template>
    </PillButton>

    <template v-if="options">
      <PillPopover name="Resolution" :label="resolution">
        <template #icon>
          <svg
            viewBox="0 0 24 24"
            class="tw-size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
            <path d="M7.5 9.5v5M10.5 9.5v5M7.5 12h3M13.5 9.5v5h1a2.5 2.5 0 0 0 0-5z" />
          </svg>
        </template>
        <template #default="{ close }">
          <div class="md:tw-w-72">
            <button
              v-for="value in options.resolutions"
              :key="value"
              type="button"
              :aria-pressed="value === resolution"
              :class="OPTION_CLASS"
              :data-testid="`video-resolution-${value}`"
              @click="chooseResolution(value, close)"
            >
              <span class="tw-flex-1">
                {{ value }}
                <span
                  v-if="RESOLUTION_HINT[value]"
                  class="tw-block tw-text-xs tw-font-normal tw-text-ink-muted"
                  >{{ RESOLUTION_HINT[value] }}</span
                >
              </span>
              <svg
                v-if="value === resolution"
                class="tw-size-4 tw-shrink-0 tw-text-accent"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </button>
          </div>
        </template>
      </PillPopover>

      <PillPopover
        name="Duration"
        :label="audioDriven ? 'Audio length' : `${durationSec}s`"
        :disabled-reason="audioDriven ? AUDIO_LENGTH_REASON : undefined"
        autofocus-selector="input"
      >
        <template #icon>
          <svg
            viewBox="0 0 24 24"
            class="tw-size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="13.5" r="7" />
            <path d="M12 10v3.5l2 1.5M9.5 3.5h5" />
          </svg>
        </template>
        <div class="tw-flex tw-flex-col tw-gap-2 tw-p-2.5 md:tw-w-80" data-testid="video-duration">
          <div class="tw-flex tw-items-baseline tw-justify-between tw-gap-3">
            <label
              :for="sliderId"
              class="tw-text-body-sm tw-font-semibold tw-tabular-nums tw-text-ink-primary"
            >
              <span class="tw-sr-only">Length, </span
              >{{ durationSec === 1 ? '1 second' : `${durationSec} seconds` }}
            </label>
            <span class="tw-text-xs tw-text-ink-muted">
              {{ options.durationSec.min }} to {{ options.durationSec.max }} seconds
            </span>
          </div>
          <!-- Token skin over a transparent native range: it keeps pointer, keyboard and a11y. -->
          <div
            class="tw-group tw-relative tw-h-11 tw-rounded-chip has-[:focus-visible]:tw-outline has-[:focus-visible]:tw-outline-2 has-[:focus-visible]:tw-outline-offset-2 has-[:focus-visible]:tw-outline-accent"
          >
            <RangeRail :ratio="durationRatio" />
            <input
              :id="sliderId"
              v-model.number="durationSec"
              type="range"
              class="tw-absolute tw-inset-0 tw-m-0 tw-size-full tw-cursor-pointer tw-appearance-none tw-bg-transparent tw-opacity-0 focus-visible:tw-outline-none"
              :min="options.durationSec.min"
              :max="options.durationSec.max"
              :aria-valuetext="`${durationSec} seconds`"
              data-testid="video-duration-slider"
            />
          </div>
        </div>
      </PillPopover>

      <!-- The studio sends no aspect ratio, so this explains the shape instead of faking a choice. -->
      <PillPopover name="Aspect ratio" :label="aspectLabel">
        <template #icon>
          <svg
            viewBox="0 0 24 24"
            class="tw-size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            aria-hidden="true"
          >
            <rect x="3" y="6.5" width="18" height="11" rx="2" />
          </svg>
        </template>
        <p
          class="tw-m-0 tw-px-2.5 tw-pb-2 tw-text-body-sm tw-leading-normal tw-text-ink md:tw-w-72"
          data-testid="video-aspect-note"
        >
          {{
            fromImage
              ? 'The video keeps the shape of your start image.'
              : 'Shots from text are widescreen. Add a start image to use its shape instead.'
          }}
        </p>
      </PillPopover>
    </template>
  </div>
</template>
