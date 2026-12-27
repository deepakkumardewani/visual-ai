<script setup lang="ts">
import {
  convertTtsTags,
  FeatureType,
  getModelDefinition,
  MODEL_IDS,
  parseTtsText,
  TTS_DEFAULT_VOICE,
  type MediaAssetDto,
  type MediaCostInput,
  type MediaModelKey,
  type SpeechModelKey,
} from '@visual-ai/shared';
import { computed, nextTick, ref, watch } from 'vue';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import JobRow from '@/components/Library/JobRow.vue';
import LibraryView from '@/components/Library/LibraryView.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import SpeechComposer from '@/components/Speech/SpeechComposer.vue';
import { speechLede } from '@/components/Speech/speechCopy';
import { SPEECH_EXAMPLES } from '@/components/Speech/speechExamples';
import type { MediaModelChoice } from '@/components/Studio/mediaModelOptions';
import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import MobileGenerateBar from '@/components/Studio/MobileGenerateBar.vue';
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import StudioHero from '@/components/Studio/StudioHero.vue';

import { useMediaCost } from '@/composables/useMediaCost';
import { useMediaDraft } from '@/composables/useMediaDraft';
import { usePageSeo } from '@/composables/usePageSeo';
import { useStudioRun } from '@/composables/useStudioRun';
import { useTtsEditor } from '@/composables/useTtsEditor';

import { MEDIA_MODELS } from '@/utils/models';

const SPEECH_ENDPOINT = '/generate/audio/speech';
const STUDIO = FeatureType.SPEECH;
const SPEECH_MODELS: readonly SpeechModelKey[] = [
  'INWORLD_TTS_2',
  'INWORLD_TTS_15_MAX',
  'MINIMAX_SPEECH_28_HD',
  'MINIMAX_SPEECH_28_TURBO',
  'CHATTERBOX_TURBO',
];
const DEFAULT_MODEL: SpeechModelKey = 'INWORLD_TTS_2';
const TEXT_REQUIRED_REASON = 'Type what you want spoken.';
const NO_SPEECH_REASON = 'Add some words to speak. Tags alone make no sound.';
const TRIES = SPEECH_EXAMPLES.map(({ label }) => label);

usePageSeo({
  title: 'Speech studio – Visual AI',
  description: 'Turn text into natural speech with Inworld, Minimax and Chatterbox voices.',
  path: '/audio/speech',
});

const { draft } = useMediaDraft();

// ---- composer -------------------------------------------------------------------------------
// Script, voice and model live here because the hero and the docked composer are separate mounts.
const modelKey = ref<SpeechModelKey>(DEFAULT_MODEL);
const voiceCatalog = (key: SpeechModelKey) => getModelDefinition(key).media?.voices;
const voice = ref<string>(TTS_DEFAULT_VOICE[voiceCatalog(DEFAULT_MODEL) ?? 'inworld']);

const tts = useTtsEditor({ modelKey, initialText: draft.text });
watch(tts.text, (text) => {
  draft.text = text;
});

const chars = computed(() => tts.text.value.length);
/** Switching models rewrites or drops cues, so each model is priced on the script it would be sent. */
const costInput = (key: MediaModelKey): MediaCostInput => ({
  kind: 'chars',
  chars:
    key === modelKey.value
      ? chars.value
      : convertTtsTags(tts.doc.value, key as SpeechModelKey).text.length,
});
const { cost, estimated } = useMediaCost({
  modelKey,
  input: () => costInput(modelKey.value),
});
const costCredits = computed(() => cost.value ?? 0);

const definition = computed(() => getModelDefinition(modelKey.value));
const media = computed(() => definition.value.media);
const provider = computed(
  () => MEDIA_MODELS.find(({ id }) => id === MODEL_IDS[modelKey.value])?.provider ?? '',
);
const limit = computed(() => media.value?.textLimit ?? 0);
const accepts = (field: string) => Boolean(media.value && Object.hasOwn(media.value.inputs, field));

const disabledReason = computed(() => {
  if (!tts.text.value.trim()) return TEXT_REQUIRED_REASON;
  if (!tts.hasSpeakableText.value) return NO_SPEECH_REASON;
  if (chars.value > limit.value) {
    const over = (chars.value - limit.value).toLocaleString();
    return `The text is ${over} characters over the ${limit.value.toLocaleString()} limit. Shorten it to generate.`;
  }
  return '';
});

const isPickerOpen = ref(false);
function openPicker() {
  isPickerOpen.value = true;
}

/** Waits for the picker to close and hand focus back, so a conversion dialog keeps its own focus. */
async function chooseModel(choice: MediaModelChoice) {
  await nextTick();
  tts.requestModelSwitch(choice.modelKey as SpeechModelKey);
}

function focusScript() {
  tts.editor.commands.focus('end');
}

/** Cues the current model cannot read are converted, so an example is always ready to generate. */
function fillExample(label: string) {
  const example = SPEECH_EXAMPLES.find((entry) => entry.label === label);
  if (!example) return;
  tts.setDoc(convertTtsTags(example.doc, modelKey.value).doc);
  focusScript();
}

// ---- job ------------------------------------------------------------------------------------
/** Only fields the chosen model declares are sent; the server recounts and prices the text. */
function buildBody() {
  return {
    modelKey: modelKey.value,
    text: tts.text.value,
    ...(accepts('voice') && { voice: voice.value }),
    ...(accepts('emotion') && tts.emotion.value && { emotion: tts.emotion.value }),
  };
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
  endpoint: SPEECH_ENDPOINT,
  disabledReason,
  buildSubmission: () => ({
    prompt: tts.text.value,
    modelLabel: definition.value.label,
    body: buildBody(),
  }),
  focusComposer: focusScript,
});

const composerProps = computed(() => ({
  tts,
  modelKey: modelKey.value,
  provider: provider.value,
  cost: costCredits.value,
  estimated: estimated.value,
  busy: job.isBusy.value,
  disabledReason: disabledReason.value,
  modelExpanded: isPickerOpen.value,
}));

// ---- result ---------------------------------------------------------------------------------
/** Cues are written in their model's own syntax, so the script comes back with that model. */
function reuse(asset: MediaAssetDto) {
  const source = SPEECH_MODELS.find((key) => key === asset.modelKey) ?? modelKey.value;
  tts.setDoc([]);
  tts.requestModelSwitch(source);
  tts.setDoc(parseTtsText(asset.prompt ?? '', source));
  void editInComposer();
}
</script>

<template>
  <StudioFrame
    v-model:tab="tab"
    :studio="STUDIO"
    :state="layout"
    :busy="job.isBusy.value"
    loading-label="Loading your speech"
  >
    <template #hero>
      <StudioHero
        eyebrow="Speech"
        heading="Give it a voice."
        :lede="speechLede(modelKey)"
        :tries="TRIES"
        :intro="playIntro"
        @try="fillExample"
      >
        <SpeechComposer
          v-bind="composerProps"
          v-model:voice="voice"
          hero
          @generate="generate"
          @open-model="openPicker"
        />
      </StudioHero>
    </template>

    <template #composer>
      <span class="tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-accent-text"
        >Audio studio</span
      >
      <h1 class="tw-m-0 tw-font-display tw-text-[2rem] tw-font-normal tw-text-ink-primary">
        Speech
      </h1>
      <p class="tw-mb-5 tw-mt-1 tw-text-sm tw-text-ink-muted">
        Write the lines, cast the voice, hear it read.
      </p>
      <SpeechComposer
        v-bind="composerProps"
        v-model:voice="voice"
        @generate="generate"
        @open-model="openPicker"
      />
    </template>

    <template #loading-header>
      <h2
        class="tw-m-0 tw-mb-4 tw-font-display tw-text-[1.625rem] tw-font-normal tw-text-ink-primary"
      >
        Your speech
      </h2>
    </template>

    <template #stage>
      <div ref="stage">
        <LibraryView
          preset="speech"
          title="Your speech"
          search-placeholder="Search titles and scripts"
          compact
          hide-type-tabs
          :hide-empty="job.state.value.phase !== 'idle'"
          @reuse="reuse"
        >
          <template #top="{ openMenu, setFavorite }">
            <JobRow
              :state="job.state.value"
              kind="speech"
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
          <ProviderIcon :provider="provider" glyph="voice" size="sm" class="!tw-size-4" />
        </template>
      </MobileGenerateBar>
    </template>
  </StudioFrame>

  <MediaModelPicker
    v-model:open="isPickerOpen"
    :models="SPEECH_MODELS"
    :selected="modelKey"
    label="Choose a speech model"
    section-label="Speech models"
    :draft="{ textChars: chars }"
    :cost-input="costInput"
    @choose="chooseModel"
  />
  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>
