<script setup lang="ts">
import {
  getModelDefinition,
  MEDIA_PROMPT_MAX_CHARS,
  STABLE_AUDIO_CFG_SCALE,
  STABLE_AUDIO_STEPS,
  type MusicStudioModelKey,
} from '@visual-ai/shared';
import { computed, useId } from 'vue';

import DurationControl from '@/components/Music/DurationControl.vue';
import MoodGenreChips from '@/components/Music/MoodGenreChips.vue';
import { composeMusicPrompt } from '@/components/Music/musicPicks';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import {
  adjustableLength,
  resolvedLength,
  AUTO_LENGTH,
} from '@/components/Studio/mediaModelOptions';
import PillButton from '@/components/Studio/PillButton.vue';
import PillPopover from '@/components/Studio/PillPopover.vue';
import { DOCK_TARGET_ATTR } from '@/components/Studio/studioFrameTokens';

import { formatTimeCode } from '@/utils/timeCode';

const NEGATIVE_MAX_CHARS = 500;
const LYRIA_ENGLISH_HINT = 'Works best with prompts written in English.';
const FIELD_CLASS =
  'tw-h-11 tw-rounded-xl tw-border tw-border-solid tw-border-hairline tw-bg-surface-1 tw-px-3 tw-text-body-sm tw-text-ink-primary placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent';

const props = withDefaults(
  defineProps<{
    modelKey: MusicStudioModelKey;
    modelLabel: string;
    provider: string;
    cost: number;
    /** Centered first-run composer: keeps its own model pill and Generate below 1024px. */
    hero?: boolean;
    busy?: boolean;
    /** Why Generate is blocked; empty means it can run. */
    disabledReason?: string;
    /** The page's model picker is open. */
    modelExpanded?: boolean;
  }>(),
  { hero: false, busy: false, disabledReason: '', modelExpanded: false },
);

const emit = defineEmits<{ generate: []; 'open-model': [] }>();

const prompt = defineModel<string>('prompt', { required: true });
const moods = defineModel<string[]>('moods', { required: true });
const genres = defineModel<string[]>('genres', { required: true });
/** Requested seconds; null is Auto. */
const durationSec = defineModel<number | null>('durationSec', { required: true });
const negativePrompt = defineModel<string>('negativePrompt', { required: true });
const steps = defineModel<number>('steps', { required: true });
const cfgScale = defineModel<number>('cfgScale', { required: true });

const id = useId();
const media = computed(() => getModelDefinition(props.modelKey).media);
const accepts = (field: string) => Boolean(media.value && Object.hasOwn(media.value.inputs, field));

const durationRange = computed(() => adjustableLength(props.modelKey));
const exactSeconds = computed({
  get: () => durationSec.value ?? resolvedLength(props.modelKey, AUTO_LENGTH) ?? 0,
  set: (value: number) => {
    durationSec.value = value;
  },
});
const durationLabel = computed(() =>
  durationSec.value === null ? 'duration' : formatTimeCode(durationSec.value),
);

const promptMax = computed(() => media.value?.prompt?.max ?? MEDIA_PROMPT_MAX_CHARS);
/** Counts what is sent, picks included, so the limit is never a surprise. */
const sentChars = computed(
  () => composeMusicPrompt(prompt.value, { moods: moods.value, genres: genres.value }).length,
);
const isOverLimit = computed(() => sentChars.value > promptMax.value);
const isInstrumentalOnly = computed(() => accepts('instrumental'));
const hasAdvanced = computed(() => accepts('steps') || accepts('cfgScale'));
/** An empty prompt explains itself; any other block needs its reason in sight. */
const isReasonVisible = computed(() => Boolean(prompt.value.trim()));
const splitOnlyClass = computed(() => ({ 'max-lg:tw-hidden': !props.hero }));
</script>

<template>
  <div
    :[DOCK_TARGET_ATTR]="hero ? undefined : ''"
    class="tw-rounded-[1.25rem] tw-bg-canvas tw-text-left tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-border has-[textarea:focus-visible]:tw-outline has-[textarea:focus-visible]:tw-outline-2 has-[textarea:focus-visible]:tw-outline-offset-2 has-[textarea:focus-visible]:tw-outline-accent"
    data-testid="music-composer"
  >
    <div class="tw-px-[1.125rem] tw-pt-4">
      <label :for="`${id}-prompt`" class="tw-sr-only">Describe the music</label>
      <textarea
        :id="`${id}-prompt`"
        v-model="prompt"
        rows="3"
        :maxlength="promptMax"
        :aria-describedby="`${id}-count`"
        placeholder="A place, a moment, a feeling. Instruments help."
        class="tw-block tw-w-full tw-resize-none tw-rounded-none tw-border-0 tw-bg-transparent tw-p-0 tw-text-lg tw-leading-normal tw-text-ink-primary placeholder:tw-text-ink-muted focus-visible:tw-outline-none"
        data-testid="music-prompt"
      />
      <p
        :id="`${id}-count`"
        class="tw-m-0 tw-mt-1 tw-text-right tw-text-xs tw-tabular-nums"
        :class="isOverLimit ? 'tw-font-semibold tw-text-error' : 'tw-text-ink-muted'"
      >
        {{ sentChars }} / {{ promptMax }}
      </p>
    </div>

    <div class="tw-flex tw-flex-col tw-gap-3 tw-px-[1.125rem] tw-pb-3.5 tw-pt-2">
      <MoodGenreChips
        v-model:moods="moods"
        v-model:genres="genres"
        v-model:duration-sec="durationSec"
        :model-key="modelKey"
      />

      <p
        v-if="isInstrumentalOnly"
        class="tw-m-0 tw-text-body-sm tw-text-ink-muted"
        data-testid="instrumental-note"
      >
        Instrumental only: lyrics are not used, and a style prompt is required.
      </p>
      <p
        v-if="modelKey === 'LYRIA_2'"
        class="tw-m-0 tw-text-body-sm tw-text-ink-muted"
        data-testid="lyria-hint"
      >
        {{ LYRIA_ENGLISH_HINT }}
      </p>

      <div v-if="accepts('negativePrompt')" class="tw-flex tw-items-center tw-gap-3">
        <label
          :for="`${id}-avoid`"
          class="tw-w-[3.875rem] tw-shrink-0 tw-text-xs tw-font-medium tw-uppercase tw-tracking-widest tw-text-ink-muted"
        >
          Avoid
        </label>
        <input
          :id="`${id}-avoid`"
          v-model="negativePrompt"
          type="text"
          class="tw-min-w-0 tw-flex-1"
          :class="FIELD_CLASS"
          :maxlength="NEGATIVE_MAX_CHARS"
          placeholder="Vocals, drums"
          data-testid="music-avoid"
        />
      </div>

      <details v-if="hasAdvanced" class="tw-group/adv" data-testid="music-advanced">
        <summary
          class="tw-inline-flex tw-min-h-8 tw-cursor-pointer tw-list-none tw-items-center tw-gap-1.5 tw-rounded tw-text-body-sm tw-font-medium tw-text-ink hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        >
          Advanced
          <svg
            class="tw-size-3.5 tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo group-open/adv:tw-rotate-180 motion-reduce:tw-transition-none"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </summary>
        <div class="tw-mt-2 tw-flex tw-flex-wrap tw-gap-6">
          <label class="tw-flex tw-flex-col tw-gap-1 tw-text-body-sm tw-text-ink-primary">
            Steps
            <input
              v-model.number="steps"
              type="number"
              class="tw-w-24"
              :class="FIELD_CLASS"
              :min="STABLE_AUDIO_STEPS.min"
              :max="STABLE_AUDIO_STEPS.max"
            />
          </label>
          <label class="tw-flex tw-flex-col tw-gap-1 tw-text-body-sm tw-text-ink-primary">
            Prompt strength
            <input
              v-model.number="cfgScale"
              type="number"
              class="tw-w-24"
              :class="FIELD_CLASS"
              :min="STABLE_AUDIO_CFG_SCALE.min"
              :max="STABLE_AUDIO_CFG_SCALE.max"
            />
          </label>
        </div>
      </details>
    </div>

    <!-- Below 1024px MobileGenerateBar shows the split composer's reason. -->
    <p
      v-if="disabledReason"
      :id="`${id}-reason`"
      :class="
        isReasonVisible
          ? [
              'tw-m-0 tw-px-[1.125rem] tw-pb-3 tw-text-right tw-text-body-sm tw-text-error',
              splitOnlyClass,
            ]
          : 'tw-sr-only'
      "
      data-testid="music-disabled-reason"
    >
      {{ disabledReason }}
    </p>

    <!-- Below 1024px the split composer's model pill and Generate live in MobileGenerateBar (R87). -->
    <div
      :class="{ 'max-lg:tw-hidden': !hero && !durationRange }"
      class="tw-flex tw-items-center tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-px-3 tw-pb-3 tw-pt-2.5 max-lg:tw-flex-wrap"
      data-testid="music-action-row"
    >
      <PillButton
        name="Model"
        :label="modelLabel"
        :expanded="modelExpanded"
        :class="splitOnlyClass"
        @click="emit('open-model')"
      >
        <template #icon
          ><ProviderIcon :provider="provider" size="sm" class="!tw-size-4"
        /></template>
      </PillButton>
      <PillPopover
        v-if="durationRange"
        name="Duration"
        :label="durationLabel"
        :auto="durationSec === null"
      >
        <div class="tw-flex tw-flex-col tw-gap-2 tw-p-2.5 md:tw-w-80">
          <DurationControl
            v-model="exactSeconds"
            :min="durationRange.min"
            :max="durationRange.max"
          />
          <button
            type="button"
            :aria-pressed="durationSec === null"
            class="tw-min-h-11 tw-self-start tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-0 tw-text-body-sm tw-font-medium tw-text-ink hover:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-accent aria-pressed:tw-text-accent-text"
            data-testid="duration-auto"
            @click="durationSec = null"
          >
            Auto duration
          </button>
        </div>
      </PillPopover>
      <GenerateButton
        class="tw-ml-auto"
        :class="hero ? 'max-lg:tw-w-full max-lg:tw-justify-between' : 'max-lg:tw-hidden'"
        :cost="cost"
        :busy="busy"
        :disabled="Boolean(disabledReason)"
        :described-by="disabledReason ? `${id}-reason` : undefined"
        @generate="emit('generate')"
      />
    </div>
  </div>
</template>
