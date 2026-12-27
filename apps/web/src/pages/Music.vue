<script setup lang="ts">
import {
  FeatureType,
  getModelDefinition,
  MEDIA_PROMPT_MAX_CHARS,
  MODEL_IDS,
  STABLE_AUDIO_CFG_SCALE,
  STABLE_AUDIO_DURATION_SEC,
  STABLE_AUDIO_STEPS,
  type MediaAssetDto,
  type MediaCostInput,
  type MusicStudioModelKey,
} from '@visual-ai/shared';
import { useLocalStorage } from '@vueuse/core';
import { computed, reactive, ref, watch } from 'vue';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import JobRow from '@/components/Library/JobRow.vue';
import LibraryView from '@/components/Library/LibraryView.vue';
import MusicComposer from '@/components/Music/MusicComposer.vue';
import { composeMusicPrompt, sanitizePicks, type MusicPicks } from '@/components/Music/musicPicks';
import SleevePreview from '@/components/Music/SleevePreview.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import {
  adjustableLength,
  AUTO_LENGTH,
  type MediaModelChoice,
} from '@/components/Studio/mediaModelOptions';
import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import MobileGenerateBar from '@/components/Studio/MobileGenerateBar.vue';
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import StudioHero from '@/components/Studio/StudioHero.vue';

import { useMediaCost } from '@/composables/useMediaCost';
import { useMediaDraft } from '@/composables/useMediaDraft';
import { usePageSeo } from '@/composables/usePageSeo';
import { useStudioRun } from '@/composables/useStudioRun';

import { MEDIA_MODELS } from '@/utils/models';
import { formatTimeCode } from '@/utils/timeCode';

const MUSIC_ENDPOINT = '/generate/audio/music';
const PICKS_STORAGE_KEY = 'visual-ai-music-picks';
const STUDIO = FeatureType.MUSIC;
const MUSIC_MODELS: readonly MusicStudioModelKey[] = [
  'STABLE_AUDIO_25',
  'LYRIA_2',
  'MINIMAX_MUSIC_26',
];
const DEFAULT_MODEL: MusicStudioModelKey = 'LYRIA_2';
const PROMPT_REQUIRED_REASON = 'Describe the music you want to make.';
const TRIES = ['Rainy lo-fi study beat', 'Bollywood brass fanfare', 'Calm sitar for a yoga intro'];

usePageSeo({
  title: 'Music studio – Visual AI',
  description: 'Make instrumental music from a prompt with Lyria 2, Stable Audio or Minimax.',
  path: '/audio/music',
});

const { draft } = useMediaDraft();

// ---- composer -------------------------------------------------------------------------------
const modelKey = ref<MusicStudioModelKey>(DEFAULT_MODEL);
const negativePrompt = ref('');
const steps = ref<number>(STABLE_AUDIO_STEPS.default);
const cfgScale = ref<number>(STABLE_AUDIO_CFG_SCALE.default);
const storedPicks = useLocalStorage<MusicPicks>(PICKS_STORAGE_KEY, { moods: [], genres: [] });
const picks = reactive(sanitizePicks(storedPicks.value));
watch(picks, (next) => {
  storedPicks.value = { ...next };
});

const model = computed(() => MEDIA_MODELS.find(({ id }) => id === MODEL_IDS[modelKey.value]));
const definition = computed(() => getModelDefinition(modelKey.value));
const media = computed(() => definition.value.media);
const accepts = (field: string) => Boolean(media.value && Object.hasOwn(media.value.inputs, field));

const costInput = (): MediaCostInput => ({ kind: 'file' });
const { cost } = useMediaCost({ modelKey, input: costInput });
const costCredits = computed(() => cost.value ?? 0);
const promptToSend = computed(() => composeMusicPrompt(draft.prompt, picks));
const promptMax = computed(() => media.value?.prompt?.max ?? MEDIA_PROMPT_MAX_CHARS);
const lengthLabel = computed(() => {
  if (!adjustableLength(modelKey.value)) return formatTimeCode(media.value?.durationSec?.max ?? 0);
  return draft.durationSec === null ? 'Auto duration' : formatTimeCode(draft.durationSec);
});

const disabledReason = computed(() => {
  if (!draft.prompt.trim()) return PROMPT_REQUIRED_REASON;
  if (promptToSend.value.length > promptMax.value) {
    return draft.prompt.trim().length > promptMax.value
      ? `The prompt is over ${promptMax.value} characters.`
      : `Over ${promptMax.value} characters with picks. Shorten it or remove a pick.`;
  }
  return '';
});

const isPickerOpen = ref(false);
function openPicker() {
  isPickerOpen.value = true;
}

/** A fixed-length model must not reset the length picked for another one. */
function chooseModel(choice: MediaModelChoice) {
  modelKey.value = choice.modelKey as MusicStudioModelKey;
  if (adjustableLength(choice.modelKey)) {
    draft.durationSec = choice.length === AUTO_LENGTH ? null : choice.length;
  }
}

// ---- job ------------------------------------------------------------------------------------
/** Only fields the chosen model declares are sent; the server rejects anything else. */
function buildBody() {
  return {
    modelKey: modelKey.value,
    prompt: promptToSend.value,
    ...(accepts('durationSec') && {
      durationSec: draft.durationSec ?? STABLE_AUDIO_DURATION_SEC.default,
    }),
    ...(accepts('negativePrompt') &&
      negativePrompt.value.trim() && { negativePrompt: negativePrompt.value.trim() }),
    ...(accepts('steps') && { steps: steps.value }),
    ...(accepts('cfgScale') && { cfgScale: cfgScale.value }),
    ...(accepts('instrumental') && { instrumental: true }),
  };
}

const composerPane = ref<HTMLElement | null>(null);
function focusPrompt() {
  composerPane.value?.querySelector('textarea')?.focus();
}

const {
  job,
  layout,
  playIntro,
  tab,
  stage,
  submitted,
  generate,
  retry,
  editInComposer,
  playTrack,
} = useStudioRun({
  studio: STUDIO,
  endpoint: MUSIC_ENDPOINT,
  disabledReason,
  buildSubmission: () => ({
    prompt: promptToSend.value,
    modelLabel: definition.value.label,
    body: buildBody(),
  }),
  focusComposer: focusPrompt,
});

const composerProps = computed(() => ({
  modelKey: modelKey.value,
  modelLabel: definition.value.label,
  provider: model.value?.provider ?? '',
  cost: costCredits.value,
  busy: job.isBusy.value,
  disabledReason: disabledReason.value,
  modelExpanded: isPickerOpen.value,
}));

// ---- result ---------------------------------------------------------------------------------
/** The stored prompt already contains its picks, so they are cleared rather than added twice. */
function reuse(asset: MediaAssetDto) {
  draft.prompt = asset.prompt ?? '';
  picks.moods = [];
  picks.genres = [];
  void editInComposer();
}
</script>

<template>
  <StudioFrame
    v-model:tab="tab"
    :studio="STUDIO"
    :state="layout"
    :busy="job.isBusy.value"
    loading-label="Loading your music"
  >
    <template #hero>
      <StudioHero
        eyebrow="Music"
        heading="Score the moment."
        lede="Say where you are and how it feels. Pick a mood if you like. You get an instrumental to keep."
        :tries="TRIES"
        :intro="playIntro"
        @try="draft.prompt = $event"
      >
        <MusicComposer
          v-bind="composerProps"
          v-model:prompt="draft.prompt"
          v-model:moods="picks.moods"
          v-model:genres="picks.genres"
          v-model:duration-sec="draft.durationSec"
          v-model:negative-prompt="negativePrompt"
          v-model:steps="steps"
          v-model:cfg-scale="cfgScale"
          hero
          @generate="generate"
          @open-model="openPicker"
        />
      </StudioHero>
    </template>

    <template #composer>
      <div ref="composerPane">
        <span class="tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-accent-text">
          Audio studio
        </span>
        <h1 class="tw-m-0 tw-font-display tw-text-[2rem] tw-font-normal tw-text-ink-primary">
          Music
        </h1>
        <p class="tw-mb-5 tw-mt-1 tw-text-sm tw-text-ink-muted">Instrumentals from a few words.</p>
        <MusicComposer
          v-bind="composerProps"
          v-model:prompt="draft.prompt"
          v-model:moods="picks.moods"
          v-model:genres="picks.genres"
          v-model:duration-sec="draft.durationSec"
          v-model:negative-prompt="negativePrompt"
          v-model:steps="steps"
          v-model:cfg-scale="cfgScale"
          @generate="generate"
          @open-model="openPicker"
        />
        <SleevePreview
          class="tw-mt-5"
          :prompt="draft.prompt"
          :picks="picks"
          :length-label="lengthLabel"
        />
      </div>
    </template>

    <template #loading-header>
      <h2
        class="tw-m-0 tw-mb-4 tw-font-display tw-text-[1.625rem] tw-font-normal tw-text-ink-primary"
      >
        Your music
      </h2>
    </template>

    <template #stage>
      <div ref="stage">
        <LibraryView
          preset="music"
          title="Your music"
          compact
          hide-type-tabs
          :hide-empty="job.state.value.phase !== 'idle'"
          @reuse="reuse"
        >
          <template #top="{ openMenu, setFavorite }">
            <JobRow
              :state="job.state.value"
              kind="music"
              :job-id="submitted.jobId"
              :prompt="submitted.prompt"
              :model-label="submitted.modelLabel"
              @retry="retry"
              @dismiss="job.reset()"
              @edit="editInComposer"
              @play="playTrack"
              @more="openMenu"
              @favorite="setFavorite"
            />
          </template>
        </LibraryView>
      </div>
    </template>

    <template #mobile-bar>
      <MobileGenerateBar
        :cost="costCredits"
        :model-label="definition.label"
        :model-expanded="isPickerOpen"
        :disabled-reason="disabledReason"
        :busy="job.isBusy.value"
        @generate="generate"
        @open-model="openPicker"
      >
        <template #model-icon>
          <ProviderIcon :provider="composerProps.provider" size="sm" class="!tw-size-4" />
        </template>
      </MobileGenerateBar>
    </template>
  </StudioFrame>

  <MediaModelPicker
    v-model:open="isPickerOpen"
    :models="MUSIC_MODELS"
    :selected="modelKey"
    label="Choose a music model"
    section-label="Music models"
    :draft="{ promptChars: promptToSend.length, durationSec: draft.durationSec }"
    :cost-input="costInput"
    @choose="chooseModel"
  />
  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>
