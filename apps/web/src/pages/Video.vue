<script setup lang="ts">
import {
  FeatureType,
  getModelDefinition,
  getVideoModelOptions,
  MODEL_IDS,
  VIDEO_STUDIO_MODEL_KEYS,
  type MediaAssetDto,
  type MediaCostInput,
  type MediaModelKey,
  type VideoStudioModelKey,
} from '@visual-ai/shared';
import { createReusableTemplate } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { computed, nextTick, ref, shallowRef, watch } from 'vue';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import LibraryView from '@/components/Library/LibraryView.vue';
import ProviderIcon from '@/components/primitives/ProviderIcon.vue';
import {
  AUTO_LENGTH,
  type LengthChoice,
  type MediaModelChoice,
} from '@/components/Studio/mediaModelOptions';
import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import MobileGenerateBar from '@/components/Studio/MobileGenerateBar.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import { STUDIO_TAB } from '@/components/Studio/studioFrameTokens';
import StudioHero from '@/components/Studio/StudioHero.vue';
import RecentPrompts from '@/components/Video/RecentPrompts.vue';
import ReelStrip from '@/components/Video/ReelStrip.vue';
import VideoComposer from '@/components/Video/VideoComposer.vue';
import { fitToModel, videoCostInput } from '@/components/Video/videoCost';
import { VIDEO_INPUT, type VideoInputTab } from '@/components/Video/videoInputTabs';
import { FULL_RENDER_LABEL, joinMeta } from '@/components/Video/videoMeta';
import VideoStage from '@/components/Video/VideoStage.vue';

import { useMediaCost } from '@/composables/useMediaCost';
import { useMediaDraft } from '@/composables/useMediaDraft';
import { usePageSeo } from '@/composables/usePageSeo';
import { useHandoffPreload } from '@/composables/useStudioHandoff';
import { STUDIO_LAYOUT_STATE } from '@/composables/useStudioLayout';
import { useStudioRun } from '@/composables/useStudioRun';
import {
  type ToolVideoUpload,
  type UploadedFile,
  useToolVideoUpload,
} from '@/composables/useToolVideoUpload';

import { useHistoryStore } from '@/stores/history';

import { MEDIA_MODELS } from '@/utils/models';

const VIDEO_ENDPOINT = '/generate/video';
const STUDIO = FeatureType.VIDEO;
const DEFAULT_MODEL: VideoStudioModelKey = 'P_VIDEO';
const UPLOADING_REASON = 'Wait for your file to finish uploading.';
const PROMPT_REQUIRED_REASON = 'Describe the scene you want to make.';
const GENERATE_BUTTON_SELECTOR = '[data-testid="studio-generate"]';
const RECENT_PROMPT_COUNT = 3;
const TRIES = [
  'Drone over rice terraces',
  'Steam rising off chai, macro',
  'Rain on a tram window at night',
];

/** Everything a draft was made from, so its full render is the same shot. */
interface DraftShot {
  prompt: string;
  modelKey: VideoStudioModelKey;
  durationSec: number;
  resolution: string;
  image: UploadedFile | null;
  audio: UploadedFile | null;
  /** Price of the full render; null when it could not be worked out. */
  fullCost: number | null;
}

/** What a video job was started with, kept with the job in case the user leaves. */
interface RunDetails {
  /** The shot when the job was a draft; the composer may have moved since. */
  draftShot: DraftShot | null;
  uploadIds: readonly string[];
  meta: string;
}

const [DefineComposer, ReuseComposer] = createReusableTemplate<{ hero: boolean }>();

usePageSeo({
  title: 'Video studio – Visual AI',
  description: 'Make short videos from text, an image or your own audio with P-Video or Wan 3.',
  path: '/video',
});

const { draft: mediaDraft } = useMediaDraft();

// ---- composer -------------------------------------------------------------------------------
const modelKey = ref<VideoStudioModelKey>(DEFAULT_MODEL);
const options = computed(() => getVideoModelOptions(modelKey.value)!);
const definition = computed(() => getModelDefinition(modelKey.value));
const model = computed(() => MEDIA_MODELS.find(({ id }) => id === MODEL_IDS[modelKey.value]));
const durationSec = ref(options.value.durationSec.default);
const resolution = ref(options.value.defaultResolution);
const useDraft = ref(true);
const inputTab = ref<VideoInputTab>(VIDEO_INPUT.text);
const image = ref<UploadedFile | null>(null);
const handoff = useHandoffPreload({ assetType: 'image', purpose: 'video-image', target: image });
const audio = ref<UploadedFile | null>(null);
// Held here, not in the inputs: an upload has to outlive the switch from first run to split.
const imageUpload = useToolVideoUpload('video-image', image);
const audioUpload = useToolVideoUpload('video-audio', audio);

const supportsDraft = computed(() => options.value.supportsDraft);
const isDraft = computed(() => supportsDraft.value && useDraft.value);
// Audio is only sent to models that take it, so cost and body agree.
const activeAudio = computed(() => (options.value.supportsAudio ? audio.value : null));

/** The picker's Auto keeps the composer's length (see chooseModel), so it is priced on it too. */
const lengthFrom = (choice: LengthChoice) => (choice === AUTO_LENGTH ? durationSec.value : choice);

/** The composer's settings priced on any model: Generate asks for the current one, the picker for all. */
function costInput(
  key: MediaModelKey,
  length: LengthChoice = AUTO_LENGTH,
  draft = useDraft.value,
): MediaCostInput {
  return videoCostInput(key as VideoStudioModelKey, {
    durationSec: lengthFrom(length),
    resolution: resolution.value,
    draft,
    audioDurationSec: audio.value?.durationSec,
  });
}

const audioDriven = computed(() => Boolean(activeAudio.value));
const { cost, estimated } = useMediaCost({
  modelKey,
  input: () => costInput(modelKey.value),
  audioDriven,
});
const costCredits = computed(() => cost.value ?? 0);
const { cost: fullCost } = useMediaCost({
  modelKey,
  input: () => costInput(modelKey.value, AUTO_LENGTH, false),
});
const { cost: draftCost } = useMediaCost({
  modelKey,
  input: () => costInput(modelKey.value, AUTO_LENGTH, true),
});
const draftSaving = computed(() => {
  if (!supportsDraft.value) return undefined;
  return fullCost.value === null || draftCost.value === null ? 0 : fullCost.value - draftCost.value;
});

// A model switch keeps the user's inputs where the new model allows them and resets the rest.
watch(modelKey, () => {
  const fitted = fitToModel(modelKey.value, {
    durationSec: durationSec.value,
    resolution: resolution.value,
  });
  durationSec.value = fitted.durationSec;
  resolution.value = fitted.resolution;
  if (!options.value.supportsAudio) audioUpload.clear();
});

// A job started now would run, and charge, without the file.
const uploadReason = computed(() =>
  imageUpload.isUploading.value ||
  audioUpload.isUploading.value ||
  handoff.status.value === 'loading'
    ? UPLOADING_REASON
    : '',
);
const hasFailed = (upload: ToolVideoUpload) =>
  Boolean(upload.error.value) && !upload.uploaded.value;
// Said where Generate is pressed: the error itself may be behind another input tab.
const failedUploadNotice = computed(() => {
  const files = [hasFailed(imageUpload) && 'image', hasFailed(audioUpload) && 'audio'];
  const names = files.filter(Boolean).join(' and ');
  return names && `Could not attach your ${names}.`;
});
const disabledReason = computed(
  () => uploadReason.value || (mediaDraft.prompt.trim() ? '' : PROMPT_REQUIRED_REASON),
);

const isPickerOpen = ref(false);
function openPicker() {
  isPickerOpen.value = true;
}

function chooseModel(choice: MediaModelChoice) {
  modelKey.value = choice.modelKey as VideoStudioModelKey;
  // Auto is also what the picker shows for a length it has no preset for (7s), so the draft's
  // length carries over; the watcher above clamps it to the new model.
  durationSec.value = lengthFrom(choice.length);
}

// ---- job ------------------------------------------------------------------------------------
function buildBody(draft: boolean) {
  return {
    modelKey: modelKey.value,
    prompt: mediaDraft.prompt.trim(),
    durationSec: durationSec.value,
    resolution: resolution.value,
    ...(supportsDraft.value && { draft }),
    ...(image.value && { imageUploadId: image.value.uploadId }),
    ...(activeAudio.value && { audioUploadId: activeAudio.value.uploadId }),
  };
}

function takeDraftShot(): DraftShot {
  return {
    prompt: mediaDraft.prompt,
    modelKey: modelKey.value,
    durationSec: durationSec.value,
    resolution: resolution.value,
    image: image.value,
    audio: activeAudio.value,
    fullCost: fullCost.value,
  };
}

function dropFailedUploads() {
  for (const upload of [imageUpload, audioUpload]) if (hasFailed(upload)) upload.clear();
}

function buildSubmission() {
  // Pressing Generate next to the notice accepts going on without the file.
  dropFailedUploads();
  const details: RunDetails = {
    draftShot: isDraft.value ? takeDraftShot() : null,
    uploadIds: [image.value, activeAudio.value].flatMap((file) => (file ? [file.uploadId] : [])),
    meta: joinMeta([
      definition.value.label,
      resolution.value,
      !audioDriven.value && `${durationSec.value}s`,
      isDraft.value && 'draft',
    ]),
  };
  return {
    prompt: mediaDraft.prompt.trim(),
    modelLabel: definition.value.label,
    body: buildBody(isDraft.value),
    details,
  };
}

const composerPane = ref<HTMLElement | null>(null);
const {
  job,
  layout,
  playIntro,
  tab,
  stage: stagePane,
  submitted,
  generate,
  retry,
  editInComposer,
} = useStudioRun<RunDetails>({
  studio: STUDIO,
  endpoint: VIDEO_ENDPOINT,
  disabledReason,
  buildSubmission,
  focusComposer: () => composerPane.value?.querySelector('textarea')?.focus(),
  arrivalNotice: (_asset, details) =>
    details?.draftShot
      ? {
          text: 'Draft ready. Happy with the motion?',
          action: { label: FULL_RENDER_LABEL, run: () => void prepareFinalRender() },
        }
      : undefined,
});
const jobPhase = computed(() => job.state.value.phase);

// ---- full render ----------------------------------------------------------------------------
/** The finished draft on offer, with the shot it was made from. */
const draft = shallowRef<{ id: string; shot: DraftShot } | null>(null);
const isRenderPrepared = ref(false);
/** The switch was on before the full render turned it off, so it goes back on afterwards. */
const shouldResumeDrafts = ref(false);
const renderNotice = computed(() =>
  isRenderPrepared.value && supportsDraft.value && !job.isBusy.value && !disabledReason.value
    ? `Full quality selected. Press Generate to render (${costCredits.value} credits).`
    : '',
);

watch(useDraft, (isOn) => {
  if (!isOn) return;
  isRenderPrepared.value = false;
  shouldResumeDrafts.value = false;
});

function restoreUpload(upload: ToolVideoUpload, file: UploadedFile | null) {
  const isInPlace = upload.uploaded.value?.uploadId === file?.uploadId;
  if (isInPlace && !upload.isUploading.value) return;
  upload.clear();
  // Its thumbnail was released when it left the composer; the stored file is still there.
  if (file) upload.uploaded.value = { ...file, previewUrl: undefined };
}

function restoreShot(shot: DraftShot) {
  dropFailedUploads();
  mediaDraft.prompt = shot.prompt;
  modelKey.value = shot.modelKey;
  durationSec.value = shot.durationSec;
  resolution.value = shot.resolution;
  restoreUpload(imageUpload, shot.image);
  restoreUpload(audioUpload, shot.audio);
}

/** Puts the draft's own shot back at the full price. Generate is focused, never pressed. */
async function prepareFinalRender() {
  if (!draft.value) return;
  restoreShot(draft.value.shot);
  if (useDraft.value) shouldResumeDrafts.value = true;
  useDraft.value = false;
  isRenderPrepared.value = true;
  tab.value = STUDIO_TAB.create;
  await nextTick();
  // The composer's own button is hidden below 1024px, where the sticky bar holds Generate.
  Array.from(document.querySelectorAll<HTMLElement>(GENERATE_BUTTON_SELECTOR))
    .find((button) => button.getClientRects().length > 0)
    ?.focus();
}

// ---- stage ----------------------------------------------------------------------------------
const { mediaAssets } = storeToRefs(useHistoryStore());
const videos = computed(() => mediaAssets.value.filter(({ feature }) => feature === STUDIO));
const pickedId = ref<string | null>(null);
/** Delivered but not stored, so only this visit can show it. */
const unsavedTake = ref<MediaAssetDto | null>(null);

const withUnsaved = (assets: readonly MediaAssetDto[]) =>
  unsavedTake.value ? [unsavedTake.value, ...assets] : [...assets];
const takes = computed(() => withUnsaved(videos.value));
const staged = computed(
  () => takes.value.find(({ id }) => id === pickedId.value) ?? takes.value[0] ?? null,
);
const isStagedDraft = computed(() => staged.value !== null && staged.value.id === draft.value?.id);
const finalRender = computed(() => {
  const shot = draft.value?.shot;
  if (!shot || shot.fullCost === null) return undefined;
  return { resolution: shot.resolution, cost: shot.fullCost };
});
const recentTakes = computed(() =>
  videos.value
    .filter(({ id, prompt }) => prompt && id !== staged.value?.id)
    .slice(0, RECENT_PROMPT_COUNT),
);

watch(
  () => (job.state.value.phase === 'succeeded' ? job.state.value.asset : null),
  (asset) => {
    if (!asset) return;
    pickedId.value = asset.id;
    unsavedTake.value = asset.saved ? null : asset;
    const shot = submitted.value.details?.draftShot ?? null;
    draft.value = shot && { id: asset.id, shot };
    if (shot) return;
    // A final render deletes the attached files server-side, so their ids must not be resent.
    // A file added while it ran was not part of it and stays.
    for (const upload of [imageUpload, audioUpload]) {
      const file = upload.uploaded.value;
      if (file && submitted.value.details?.uploadIds.includes(file.uploadId)) upload.clear();
    }
    isRenderPrepared.value = false;
    if (shouldResumeDrafts.value) useDraft.value = true;
  },
  // A job can finish while the user is on another page.
  { immediate: true },
);

function putOnStage(asset: MediaAssetDto) {
  pickedId.value = asset.id;
  if (jobPhase.value === 'failed' || jobPhase.value === 'rejected') job.reset();
  const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  stagePane.value
    ?.querySelector('[data-testid="video-stage"]')
    ?.scrollIntoView({ block: 'nearest', behavior: isReduced ? 'auto' : 'smooth' });
}

/** With no take behind the error the stage goes with it, so focus moves to the composer. */
function dismissError() {
  job.reset();
  if (!staged.value) void editInComposer();
}

/** Clears the error too, so the take it covered (perhaps a draft to render) is back on the stage. */
function editFailedPrompt() {
  job.reset();
  void editInComposer();
}

function reuse(asset: MediaAssetDto) {
  mediaDraft.prompt = asset.prompt ?? '';
  void editInComposer();
}

const composerProps = computed(() => ({
  modelKey: modelKey.value,
  provider: model.value?.provider ?? '',
  cost: costCredits.value,
  estimated: estimated.value,
  draftSaving: draftSaving.value,
  take: layout.value === STUDIO_LAYOUT_STATE.loading ? 0 : videos.value.length + 1,
  busy: job.isBusy.value,
  disabledReason: disabledReason.value,
  notice: uploadReason.value || failedUploadNotice.value || renderNotice.value,
  modelExpanded: isPickerOpen.value,
}));
</script>

<template>
  <!-- One composer for the first-run hero and the docked column. -->
  <DefineComposer v-slot="{ hero }">
    <StudioErrorState
      v-if="handoff.status.value === 'error'"
      class="tw-mb-4"
      :message="handoff.message.value"
      action-label="Dismiss"
      @action="handoff.dismiss()"
    />
    <VideoComposer
      v-bind="composerProps"
      v-model:prompt="mediaDraft.prompt"
      v-model:duration-sec="durationSec"
      v-model:resolution="resolution"
      v-model:use-draft="useDraft"
      v-model:input-tab="inputTab"
      :image-upload="imageUpload"
      :audio-upload="audioUpload"
      :hero="hero"
      @generate="generate"
      @open-model="openPicker"
    />
  </DefineComposer>

  <StudioFrame
    v-model:tab="tab"
    :studio="STUDIO"
    :state="layout"
    :busy="job.isBusy.value"
    loading-label="Loading your videos"
  >
    <template #hero>
      <StudioHero
        eyebrow="Video"
        heading="Set up the first shot."
        lede="Describe the subject, the motion and the camera. Start from an image if you want the first frame fixed."
        :tries="TRIES"
        :intro="playIntro"
        @try="mediaDraft.prompt = $event"
      >
        <ReuseComposer :hero="true" />
      </StudioHero>
    </template>

    <template #composer>
      <div ref="composerPane">
        <span class="tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-accent-text">
          Video studio
        </span>
        <h1 class="tw-m-0 tw-font-display tw-text-[2rem] tw-font-normal tw-text-ink-primary">
          Video
        </h1>
        <p class="tw-mb-5 tw-mt-1 tw-text-sm tw-text-ink-muted">
          Describe a shot. Draft it cheap, then render it properly.
        </p>
        <ReuseComposer :hero="false" />
        <RecentPrompts class="tw-mt-5" :assets="recentTakes" @reuse="reuse" />
      </div>
    </template>

    <template #loading-rows>
      <div aria-hidden="true">
        <div class="tw-aspect-video tw-rounded-card-lg tw-bg-surface-2" />
        <div class="tw-mt-6 tw-grid tw-grid-cols-2 tw-gap-3 md:tw-grid-cols-4">
          <div class="tw-aspect-[8/5] tw-rounded-2xl tw-bg-surface-2" />
          <div class="tw-aspect-[8/5] tw-rounded-2xl tw-bg-surface-2" />
          <div class="tw-aspect-[8/5] tw-rounded-2xl tw-bg-surface-2 tw-opacity-60" />
          <div class="tw-aspect-[8/5] tw-rounded-2xl tw-bg-surface-2 tw-opacity-30" />
        </div>
      </div>
    </template>

    <template #stage>
      <div ref="stagePane">
        <LibraryView
          preset="video"
          title="Your videos"
          search-placeholder="Search your videos"
          compact
          hide-type-tabs
          :hide-empty="jobPhase !== 'idle'"
          @open="putOnStage"
          @reuse="reuse"
        >
          <template #lead="{ openMenu }">
            <VideoStage
              :asset="staged"
              :state="job.state.value"
              :job="{ ...submitted, meta: submitted.details?.meta ?? '' }"
              :draft="isStagedDraft"
              :final-render="finalRender"
              @render-final="prepareFinalRender"
              @more="openMenu"
              @retry="retry"
              @dismiss="dismissError"
              @edit="editFailedPrompt"
            />
          </template>
          <template #visuals="{ assets, openMenu }">
            <ReelStrip
              :assets="withUnsaved(assets)"
              :selected-id="staged?.id"
              @select="putOnStage"
              @more="openMenu"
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
        :notice="composerProps.notice"
        :busy="job.isBusy.value"
        @generate="generate"
        @open-model="openPicker"
      >
        <template #model-icon>
          <ProviderIcon
            :provider="composerProps.provider"
            glyph="video"
            size="sm"
            class="!tw-size-4"
          />
        </template>
      </MobileGenerateBar>
    </template>
  </StudioFrame>

  <MediaModelPicker
    v-model:open="isPickerOpen"
    :models="VIDEO_STUDIO_MODEL_KEYS"
    :selected="modelKey"
    label="Choose a video model"
    section-label="Video models"
    :draft="{ promptChars: mediaDraft.prompt.trim().length, durationSec }"
    :cost-input="costInput"
    @choose="chooseModel"
  />
  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>
