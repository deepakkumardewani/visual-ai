<script setup lang="ts">
import {
  FeatureType,
  getModelDefinition,
  MODEL_IDS,
  type MediaAssetDto,
  type MediaCostInput,
  type MediaModelKey,
} from '@visual-ai/shared';
import { computed, ref, useTemplateRef } from 'vue';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import JobRow from '@/components/Library/JobRow.vue';
import LibraryView from '@/components/Library/LibraryView.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import { LYRICS_MODE, type LyricsMode } from '@/components/Song/lyricsMode';
import SongComposer from '@/components/Song/SongComposer.vue';
import { SONG_EXAMPLE_IDEAS, songDisabledReason } from '@/components/Song/songPresets';
import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import MobileGenerateBar from '@/components/Studio/MobileGenerateBar.vue';
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import StudioHero from '@/components/Studio/StudioHero.vue';

import { useMediaCost } from '@/composables/useMediaCost';
import { useMediaDraft } from '@/composables/useMediaDraft';
import { usePageSeo } from '@/composables/usePageSeo';
import { useStudioRun } from '@/composables/useStudioRun';

import { MEDIA_MODELS } from '@/utils/models';

const SONG_ENDPOINT = '/generate/audio/song';
const SONG_MODEL = 'MINIMAX_MUSIC_26';
const SONG_MODELS: readonly MediaModelKey[] = [SONG_MODEL];
const STUDIO = FeatureType.SONG;
const TRIES = SONG_EXAMPLE_IDEAS.map(({ label }) => label);

usePageSeo({
  title: 'Song studio – Visual AI',
  description: 'Turn your lyrics and a style description into a full song.',
  path: '/audio/song',
});

const { draft } = useMediaDraft();

// ---- composer -------------------------------------------------------------------------------
/** Kept here because the hero and the docked composer are separate mounts. */
const lyricsMode = ref<LyricsMode>(LYRICS_MODE.write);
const isPickerOpen = ref(false);
function openPicker() {
  isPickerOpen.value = true;
}

const definition = getModelDefinition(SONG_MODEL);
const provider = MEDIA_MODELS.find(({ id }) => id === MODEL_IDS[SONG_MODEL])?.provider ?? '';
const costInput = (): MediaCostInput => ({ kind: 'file' });
const { cost } = useMediaCost({ modelKey: SONG_MODEL, input: costInput });
const costCredits = computed(() => cost.value ?? 0);
const disabledReason = computed(() => songDisabledReason(draft.prompt, draft.lyrics));

/** An example is a whole song start: its style and its first lines. */
function fillExample(label: string) {
  const idea = SONG_EXAMPLE_IDEAS.find((example) => example.label === label);
  if (!idea) return;
  draft.prompt = `${idea.genre}, ${idea.mood}`;
  draft.lyrics = idea.lyricsSeed;
  lyricsMode.value = LYRICS_MODE.write;
}

// ---- job ------------------------------------------------------------------------------------
const composer = useTemplateRef<InstanceType<typeof SongComposer>>('composer');

/** Style and words are all this model takes. */
function buildSubmission() {
  const prompt = draft.prompt.trim();
  return { prompt, modelLabel: definition.label, body: { prompt, lyrics: draft.lyrics } };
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
  endpoint: SONG_ENDPOINT,
  disabledReason,
  buildSubmission,
  focusComposer: () => composer.value?.focusLyrics(),
});

const composerProps = computed(() => ({
  modelLabel: definition.label,
  provider,
  cost: costCredits.value,
  busy: job.isBusy.value,
  disabledReason: disabledReason.value,
  modelExpanded: isPickerOpen.value,
}));

// ---- result ---------------------------------------------------------------------------------
/** Older tracks may have no stored words; the ones being written are never blanked. */
function reuse(asset: MediaAssetDto) {
  draft.prompt = asset.prompt ?? '';
  if (asset.lyrics) draft.lyrics = asset.lyrics;
  lyricsMode.value = LYRICS_MODE.write;
  void editInComposer();
}
</script>

<template>
  <StudioFrame
    v-model:tab="tab"
    :studio="STUDIO"
    :state="layout"
    :busy="job.isBusy.value"
    loading-label="Loading your songs"
  >
    <template #hero>
      <StudioHero
        eyebrow="Song"
        heading="Write the first line."
        lede="Lyrics in labelled sections, and a style. Or pick Auto lyrics and describe the song instead."
        :tries="TRIES"
        :intro="playIntro"
        @try="fillExample"
      >
        <SongComposer
          v-bind="composerProps"
          v-model:prompt="draft.prompt"
          v-model:lyrics="draft.lyrics"
          v-model:mode="lyricsMode"
          hero
          @generate="generate"
          @open-model="openPicker"
        />
      </StudioHero>
    </template>

    <template #composer>
      <div>
        <span class="tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-accent-text">
          Audio studio
        </span>
        <h1 class="tw-m-0 tw-font-display tw-text-[2rem] tw-font-normal tw-text-ink-primary">
          Song
        </h1>
        <p class="tw-mb-5 tw-mt-1 tw-text-sm tw-text-ink-muted">
          Your words, sung. Write it, or let the model draft it.
        </p>
        <SongComposer
          ref="composer"
          v-bind="composerProps"
          v-model:prompt="draft.prompt"
          v-model:lyrics="draft.lyrics"
          v-model:mode="lyricsMode"
          @generate="generate"
          @open-model="openPicker"
        />
      </div>
    </template>

    <template #loading-header>
      <h2
        class="tw-m-0 tw-mb-4 tw-font-display tw-text-[1.625rem] tw-font-normal tw-text-ink-primary"
      >
        Your songs
      </h2>
    </template>

    <template #stage>
      <div ref="stage">
        <LibraryView
          preset="song"
          title="Your songs"
          compact
          hide-type-tabs
          :hide-empty="job.state.value.phase !== 'idle'"
          @reuse="reuse"
        >
          <template #top="{ openMenu, setFavorite }">
            <JobRow
              :state="job.state.value"
              kind="song"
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
          <ProviderIcon :provider="provider" size="sm" class="!tw-size-4" />
        </template>
      </MobileGenerateBar>
    </template>
  </StudioFrame>

  <MediaModelPicker
    v-model:open="isPickerOpen"
    :models="SONG_MODELS"
    :selected="SONG_MODEL"
    label="Choose a song model"
    section-label="Song models"
    :draft="{ promptChars: draft.prompt.length, lyricsChars: draft.lyrics.length }"
    :cost-input="costInput"
  />
  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>
