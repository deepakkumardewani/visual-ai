<script setup lang="ts">
import { type MediaAssetDto, MODEL_REGISTRY, STYLE_PRESETS } from '@visual-ai/shared';
import { createReusableTemplate, useMediaQuery } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import { computed, nextTick, ref, watch, watchEffect } from 'vue';
import { useRouter } from 'vue-router';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import Popover from '@/components/primitives/Popover.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import SketchModeSwitch from '@/components/Tools/SketchModeSwitch.vue';
import SketchOverlay from '@/components/Tools/SketchOverlay.vue';
import SketchPaperStage from '@/components/Tools/SketchPaperStage.vue';
import SketchPromptField from '@/components/Tools/SketchPromptField.vue';
import SketchRecent from '@/components/Tools/SketchRecent.vue';
import SketchSettings from '@/components/Tools/SketchSettings.vue';
import { DEFAULT_SKETCH_STRENGTH, withSketchGuidance } from '@/components/Tools/sketchStrength';
import ToolSettingsSheet from '@/components/Tools/ToolSettingsSheet.vue';
import ToolStage from '@/components/Tools/ToolStage.vue';
import ToolUnsavedNotice from '@/components/Tools/ToolUnsavedNotice.vue';

import { useFailureReset } from '@/composables/useFailureReset';
import { useOutputDownload } from '@/composables/useOutputDownload';
import { usePageSeo } from '@/composables/usePageSeo';
import { useSketchCanvas } from '@/composables/useSketchCanvas';
import { useSketchInput } from '@/composables/useSketchInput';
import { useSketchRun } from '@/composables/useSketchRun';
import { useStudioLayout } from '@/composables/useStudioLayout';
import { useStudioLibrary } from '@/composables/useStudioLibrary';
import { VIDEO_UPLOAD_RULES } from '@/composables/useToolVideoUpload';
import { useTrackArrival } from '@/composables/useTrackArrival';
import { useDialogStore } from '@/stores/dialog';
import { useGenerateStore } from '@/stores/generate';
import { useHistoryStore } from '@/stores/history';
import { useUnsavedResultsStore } from '@/stores/unsavedResults';
import { useUserStore } from '@/stores/user';
import { FeatureType } from '@/types';

import { LIBRARY_PATH } from '@/utils/dashboardRoutes';
import { BELOW_SM_QUERY, BREAKPOINT } from '@/utils/layout';
import { MODELS } from '@/utils/models';

const SKETCH_MODEL_KEYS = ['NANO_BANANA_2', 'SEEDREAM_4', 'FLUX_KONTEXT_MAX'] as const;
const STUDIO = 'tools';
const LAYOUT_ID = 'sketch';
const DRAW_FIRST_REASON = 'Draw something first.';
const UPLOAD_FIRST_REASON = 'Add an image of your sketch first.';
const PREPARING_REASON = 'Wait for your image to finish loading.';
const PROMPT_REQUIRED_REASON = 'Describe the picture.';
const BLOCKED_REASON = 'Another image is still being made.';
const REASON_ID = 'sketch-reason';
const SHEET_ID = 'sketch-settings-sheet';
/** Lifts the result toast clear of the phone bar, which (unlike the tabbed studios) stays put. */
const ACTION_BAR_OFFSET_VAR = '--tw-action-bar-offset';
const ACTION_BAR_HEIGHT = '4.0625rem';
const PROMPT_SELECTOR = '[data-testid="sketch-prompt"]';
const MODE_SWITCH_SELECTOR = '[data-testid="sketch-mode-switch"]';
const STAGE_SELECTOR = '[data-testid="tool-stage-box"]';
/** The outputs pane is a fixed 22.5rem column; the stage takes the rest. */
const STAGE_COLUMN = { '--tw-composer-width': 'calc(100% - 22.5rem)' };
const PILL_BAR_CLASS =
  'tw-flex tw-items-center tw-gap-2 tw-rounded-full tw-bg-canvas tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-border';

const [DefineStage, ReuseStage] = createReusableTemplate();
const [DefineSettings, ReuseSettings] = createReusableTemplate();
const [DefineMobileBar, ReuseMobileBar] = createReusableTemplate();

usePageSeo({
  title: 'Sketch to image – Visual AI',
  description: 'Draw a rough sketch, describe it and get a finished image.',
  path: '/tools/sketch',
});

const router = useRouter();
const dialogStore = useDialogStore();
const userStore = useUserStore();
const { styleId } = storeToRefs(useGenerateStore());
const { mediaAssets } = storeToRefs(useHistoryStore());
const { history: imageHistory, isReady: isUserReady } = storeToRefs(userStore);

// ---- sketch and settings ----------------------------------------------------------------------
const sketchModels = MODELS.filter((model) =>
  SKETCH_MODEL_KEYS.some((key) => MODEL_REGISTRY[key].key === model.id),
);
const canvasEl = ref<HTMLCanvasElement | null>(null);
const sketch = useSketchCanvas(canvasEl);
const input = useSketchInput(sketch);
const { mode } = input;
const prompt = ref('');
const strength = ref(DEFAULT_SKETCH_STRENGTH);
const modelId = ref(sketchModels[0]?.id ?? '');
const isSettingsOpen = ref(false);
const isBelowDesktop = useMediaQuery(`(max-width: ${BREAKPOINT.DESKTOP_MIN - 1}px)`);
/** Too narrow to float the Draw / Upload switch on the paper without covering the drawing. */
const isPhone = useMediaQuery(BELOW_SM_QUERY);
const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

watchEffect((onCleanup) => {
  if (!isBelowDesktop.value) return;
  const { style } = document.documentElement;
  style.setProperty(ACTION_BAR_OFFSET_VAR, ACTION_BAR_HEIGHT);
  onCleanup(() => style.removeProperty(ACTION_BAR_OFFSET_VAR));
});

const model = computed(() => sketchModels.find((item) => item.id === modelId.value));
const cost = computed(() => model.value?.creditCost ?? 1);
const styleLabel = computed(
  () => STYLE_PRESETS.find((preset) => preset.id === styleId.value)?.label ?? 'Style',
);

// ---- job and layout ---------------------------------------------------------------------------
const run = useSketchRun();
const { state: jobState, before, isBusy, isBlocked } = run;
const { dismissFailure } = useFailureReset(run, [
  prompt,
  strength,
  styleId,
  modelId,
  mode,
  input.upload,
  sketch.strokes,
]);
const { isLoaded } = useStudioLibrary(FeatureType.IMAGE);
const unsavedResults = useUnsavedResultsStore();
const imageCount = computed(
  () => imageHistory.value.length + mediaAssets.value.filter(({ type }) => type === 'image').length,
);
const { state: layout } = useStudioLayout({
  studio: LAYOUT_ID,
  generationsCount: imageCount,
  loadComplete: () => isLoaded.value && isUserReady.value,
  jobActive: () => jobState.value.phase !== 'idle',
});

const result = ref<MediaAssetDto | null>(null);
const isResultShown = ref(false);
/** An earlier image opened from the pane. */
const viewed = ref<MediaAssetDto | null>(null);

const view = computed(() => {
  if (viewed.value) return 'viewed';
  return isResultShown.value && result.value ? 'result' : 'input';
});
const stagedId = computed(
  () => viewed.value?.id ?? (view.value === 'result' ? result.value?.id : undefined),
);
const disabledReason = computed(() => {
  if (isBlocked.value) return BLOCKED_REASON;
  if (mode.value === 'upload' && input.isPreparing.value) return PREPARING_REASON;
  if (!input.hasInput.value) return mode.value === 'draw' ? DRAW_FIRST_REASON : UPLOAD_FIRST_REASON;
  return prompt.value.trim() ? '' : PROMPT_REQUIRED_REASON;
});

function showInput() {
  viewed.value = null;
  isResultShown.value = false;
}

/** In the single column the stage can be scrolled away from the button that changes it. */
async function revealStage() {
  if (!isBelowDesktop.value) return;
  await nextTick();
  document.querySelector(STAGE_SELECTOR)?.scrollIntoView({
    behavior: prefersReducedMotion.value ? 'auto' : 'smooth',
    block: 'center',
  });
}

async function generate() {
  if (disabledReason.value || isBusy.value || !model.value) return;
  if (!userStore.canAffordOutputs(1, cost.value)) {
    dialogStore.showLowCredits();
    return;
  }
  const { id, title } = model.value;
  // A result on the stage takes the canvas out of the page; it has to be back before it is read.
  showInput();
  await nextTick();
  // Read before the first run moves the canvas from the hero into the split.
  const file = await input.toFile();
  if (!file || isBusy.value) return;
  isSettingsOpen.value = false;
  run.submit({
    modelId: id,
    modelName: title,
    prompt: withSketchGuidance(prompt.value.trim(), strength.value),
    file,
    mode: mode.value,
  });
  void revealStage();
}

watch(
  () => (jobState.value.phase === 'succeeded' ? jobState.value.asset : null),
  (asset) => {
    if (!asset) return;
    result.value = asset;
    unsavedResults.keep(LAYOUT_ID, asset);
    viewed.value = null;
    isResultShown.value = true;
  },
);

const { download } = useOutputDownload();
const outputs = ref<HTMLElement | null>(null);
useTrackArrival({
  state: jobState,
  stage: outputs,
  notice: (asset) =>
    asset.saved
      ? {
          text: 'Saved to your images',
          action: { label: 'Open', run: () => void router.push(LIBRARY_PATH) },
        }
      : {
          text: 'Your picture is ready',
          action: { label: 'Download', run: () => void download(asset) },
        },
});

function openOutput(asset: MediaAssetDto) {
  if (isBusy.value) return;
  const job = jobState.value;
  // A later run, even a failed one, has already replaced the sketch this picture came from.
  const isLastResult = job.phase === 'succeeded' && job.asset.id === asset.id;
  dismissFailure();
  viewed.value = isLastResult ? null : asset;
  if (isLastResult) isResultShown.value = true;
  void revealStage();
}

/** A deleted output leaves the stage; any other one stays. */
function forget({ id, url }: MediaAssetDto) {
  // The pane also lists pictures that were not stored, and its delete already asked.
  unsavedResults.discard({ url });
  if (viewed.value?.id === id) viewed.value = null;
  if (result.value?.id !== id) return;
  result.value = null;
  isResultShown.value = false;
}

// The switch moves by being replaced, which would drop keyboard focus from it. This runs before the
// old one goes, while it can still say whether it had focus.
watch(isPhone, async () => {
  if (!document.activeElement?.closest(MODE_SWITCH_SELECTOR)) return;
  await nextTick();
  document
    .querySelector<HTMLElement>(`${MODE_SWITCH_SELECTOR} [aria-checked="true"]`)
    ?.focus({ preventScroll: true });
});

async function focusPrompt() {
  await nextTick();
  document.querySelector<HTMLElement>(PROMPT_SELECTOR)?.focus();
}

function reuse(asset: MediaAssetDto) {
  prompt.value = asset.prompt ?? '';
  // The same prompt again changes no input, but still leaves the error behind.
  dismissFailure();
  if (!isBusy.value) showInput();
  void focusPrompt();
}

function editAfterError() {
  dismissFailure();
  void focusPrompt();
}
</script>

<template>
  <DefineSettings>
    <SketchSettings
      v-model:strength="strength"
      v-model:style-id="styleId"
      v-model:model-id="modelId"
      :models="sketchModels"
    />
  </DefineSettings>

  <!-- One stage for the first run and the split. -->
  <DefineStage>
    <ToolStage
      title="Sketch"
      lede="Draw it rough. Get it finished."
      surface="paper"
      has-media
      :media-key="stagedId"
      :state="jobState"
      :max-upload-bytes="VIDEO_UPLOAD_RULES['tool-image'].maxBytes"
      :job-heading="mode === 'draw' ? 'Painting from your lines' : 'Painting from your image'"
      job-work-label="Painting"
      error-heading="The picture couldn’t be made."
      edit-label="Edit prompt"
      @retry="generate"
      @edit="editAfterError"
    >
      <template #notice>
        <ToolUnsavedNotice :tool="LAYOUT_ID" :staged-id="stagedId" />
      </template>

      <template #media>
        <SketchPaperStage
          v-model:canvas="canvasEl"
          :sketch="sketch"
          :input="input"
          :result="view === 'result' ? result : null"
          :before="before"
          :viewed="viewed"
          @close="viewed = null"
        />
      </template>

      <template v-if="isPhone && view === 'input'" #aside>
        <SketchModeSwitch v-model="mode" />
      </template>

      <template #overlay>
        <SketchOverlay
          v-model:mode="mode"
          :sketch="sketch"
          :view="view"
          :hide-switch="isPhone"
          @edit="showInput"
        />
      </template>

      <template #inspector>
        <div :class="PILL_BAR_CLASS" class="tw-p-2" data-testid="sketch-prompt-bar">
          <SketchPromptField
            v-model="prompt"
            :described-by="disabledReason ? REASON_ID : undefined"
            @submit="generate"
          />
          <Popover
            v-model:open="isSettingsOpen"
            unstyled-trigger
            animated
            placement="top-start"
            autofocus-selector="[data-testid='sketch-strength']"
            panel-class="tw-w-[23rem] tw-rounded-card-lg tw-bg-canvas tw-p-5 tw-shadow-elevated tw-ring-1 tw-ring-inset tw-ring-hairline"
          >
            <template #trigger="{ open, triggerProps }">
              <PillButton v-bind="triggerProps" name="Style" :label="styleLabel" :expanded="open" />
            </template>
            <ReuseSettings />
          </Popover>
          <GenerateButton
            :cost="cost"
            :disabled="Boolean(disabledReason)"
            :described-by="disabledReason ? REASON_ID : undefined"
            :busy="isBusy"
            @generate="generate"
          />
        </div>
      </template>

      <template #pills>
        <div :class="PILL_BAR_CLASS" class="tw-p-1.5">
          <SketchPromptField
            v-model="prompt"
            :described-by="disabledReason ? REASON_ID : undefined"
            @submit="generate"
          />
        </div>
        <ToolSettingsSheet v-model:open="isSettingsOpen" title="Style" :panel-id="SHEET_ID">
          <ReuseSettings />
        </ToolSettingsSheet>
      </template>

      <template #hint>
        <p
          :id="REASON_ID"
          data-testid="studio-reason"
          class="tw-m-0 tw-min-h-5 tw-px-4 tw-text-[0.8125rem] tw-text-ink-muted"
        >
          {{ isBusy ? '' : disabledReason }}
        </p>
      </template>
    </ToolStage>
  </DefineStage>

  <DefineMobileBar>
    <div
      class="tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-bg-canvas tw-px-4 tw-py-2.5"
      data-testid="sketch-mobile-bar"
    >
      <div class="tw-flex tw-items-center tw-gap-2">
        <PillButton
          name="Style"
          :label="styleLabel"
          :expanded="isSettingsOpen"
          :aria-controls="SHEET_ID"
          class="!tw-h-11"
          @click="isSettingsOpen = true"
        />
        <GenerateButton
          block
          class="tw-flex-1"
          :cost="cost"
          :disabled="Boolean(disabledReason)"
          :described-by="disabledReason ? REASON_ID : undefined"
          :busy="isBusy"
          @generate="generate"
        />
      </div>
    </div>
  </DefineMobileBar>

  <StudioFrame
    :studio="STUDIO"
    :state="layout"
    :mobile-tabs="false"
    :busy="isBusy"
    :style="STAGE_COLUMN"
    loading-label="Loading your images"
  >
    <template #hero>
      <div
        class="tw-mx-auto tw-w-full tw-max-w-[67.5rem] tw-px-4 tw-pb-6 tw-pt-4 lg:tw-px-7 lg:tw-pb-10 lg:tw-pt-7"
      >
        <ReuseStage />
      </div>
      <div
        v-if="isBelowDesktop"
        class="tw-sticky tw-bottom-[var(--tw-player-offset)] tw-z-10 tw-mt-auto"
      >
        <ReuseMobileBar />
      </div>
    </template>
    <template #composer>
      <ReuseStage />
    </template>
    <template #loading-rows>
      <div class="tw-grid tw-grid-cols-2 tw-gap-2.5" aria-hidden="true">
        <div class="tw-aspect-square tw-rounded-xl tw-bg-surface-2" />
        <div class="tw-aspect-square tw-rounded-xl tw-bg-surface-2" />
        <div class="tw-aspect-square tw-rounded-xl tw-bg-surface-2 tw-opacity-60" />
        <div class="tw-aspect-square tw-rounded-xl tw-bg-surface-2 tw-opacity-30" />
      </div>
    </template>
    <template #stage>
      <div ref="outputs">
        <SketchRecent
          :selected-id="stagedId"
          :new-id="result?.id"
          @open="openOutput"
          @deleted="forget"
          @reuse="reuse"
        />
      </div>
    </template>
    <template v-if="isBelowDesktop" #mobile-bar>
      <ReuseMobileBar />
    </template>
  </StudioFrame>

  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>
