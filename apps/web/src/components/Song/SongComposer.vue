<script setup lang="ts">
/** Lyrics first, then how the song sounds, then the model and Generate. */
import { SONG_PROMPT_LIMITS } from '@visual-ai/shared';
import { computed, useId, useTemplateRef } from 'vue';

import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import LyricsEditor from '@/components/Song/LyricsEditor.vue';
import type { LyricsMode } from '@/components/Song/lyricsMode';
import StylesPanel from '@/components/Song/StylesPanel.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import { DOCK_TARGET_ATTR, DOCKED_ACTION_ROW_CLASS } from '@/components/Studio/studioFrameTokens';

withDefaults(
  defineProps<{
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

/** The style text; sent to the model as the prompt. */
const prompt = defineModel<string>('prompt', { required: true });
const lyrics = defineModel<string>('lyrics', { required: true });
const mode = defineModel<LyricsMode>('mode', { required: true });

const id = useId();
const lyricsEditor = useTemplateRef<InstanceType<typeof LyricsEditor>>('lyricsEditor');
/** An empty composer explains itself; once something is written, any block needs its reason in sight. */
const isReasonVisible = computed(() => Boolean(prompt.value.trim() || lyrics.value.trim()));
const isStyleAtLimit = computed(() => prompt.value.length >= SONG_PROMPT_LIMITS.max);

/** Fields scrolled to by keyboard focus stop above the pinned row instead of behind it. */
const CLEAR_OF_ACTION_ROW_CLASS = 'lg:[&_:is(input,textarea,button)]:tw-scroll-mb-32';

defineExpose({ focusLyrics: () => lyricsEditor.value?.focus() });
</script>

<template>
  <div
    :[DOCK_TARGET_ATTR]="hero ? undefined : ''"
    class="tw-flex tw-flex-col tw-gap-3.5 tw-text-left"
    :class="{ [CLEAR_OF_ACTION_ROW_CLASS]: !hero }"
    data-testid="song-composer"
  >
    <LyricsEditor ref="lyricsEditor" v-model="lyrics" v-model:mode="mode" :hero="hero" />

    <div class="tw-flex tw-flex-col tw-gap-1.5">
      <div class="tw-flex tw-items-baseline tw-justify-between tw-gap-3 tw-px-1">
        <label :for="`${id}-style`" class="tw-text-sm tw-font-semibold tw-text-ink-primary">
          Style
        </label>
        <span
          :id="`${id}-style-count`"
          class="tw-text-xs tw-tabular-nums"
          :class="isStyleAtLimit ? 'tw-font-semibold tw-text-error' : 'tw-text-ink-muted'"
          data-testid="style-counter"
          >{{ prompt.length }} / {{ SONG_PROMPT_LIMITS.max }}</span
        >
      </div>
      <input
        :id="`${id}-style`"
        v-model="prompt"
        type="text"
        :maxlength="SONG_PROMPT_LIMITS.max"
        :aria-describedby="`${id}-style-count`"
        placeholder="Genre, mood, instruments"
        class="tw-h-11 tw-w-full tw-rounded-xl tw-border tw-border-solid tw-border-hairline tw-bg-canvas tw-px-4 tw-text-base tw-text-ink-primary placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent"
        data-testid="style-input"
      />
    </div>
    <StylesPanel v-model="prompt" :hero="hero" />

    <!-- Below 1024px the split composer's reason, model pill and Generate live in MobileGenerateBar (R87). -->
    <div :class="{ [DOCKED_ACTION_ROW_CLASS]: !hero }" data-testid="song-action-row">
      <p
        v-if="disabledReason"
        :id="`${id}-reason`"
        :class="
          isReasonVisible
            ? 'tw-m-0 tw-pb-2.5 tw-text-right tw-text-body-sm tw-text-error'
            : 'tw-sr-only'
        "
        data-testid="song-disabled-reason"
      >
        {{ disabledReason }}
      </p>
      <div class="tw-flex tw-items-center tw-gap-2" :class="{ 'max-lg:tw-flex-wrap': hero }">
        <PillButton
          name="Model"
          :label="modelLabel"
          :expanded="modelExpanded"
          @click="emit('open-model')"
        >
          <template #icon
            ><ProviderIcon :provider="provider" size="sm" class="!tw-size-4"
          /></template>
        </PillButton>
        <GenerateButton
          class="tw-ml-auto"
          :class="{ 'max-lg:tw-w-full max-lg:tw-justify-between': hero }"
          :cost="cost"
          :busy="busy"
          :disabled="Boolean(disabledReason)"
          :described-by="disabledReason ? `${id}-reason` : undefined"
          @generate="emit('generate')"
        />
      </div>
    </div>
  </div>
</template>
