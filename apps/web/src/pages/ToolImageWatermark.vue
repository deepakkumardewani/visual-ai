<script setup lang="ts">
import {
  FeatureType,
  IMAGE_WATERMARK_OPACITY,
  IMAGE_WATERMARK_SCALE,
  type ImageWatermarkPosition,
  type MediaAssetDto,
} from '@visual-ai/shared';
import { createReusableTemplate } from '@vueuse/core';
import { computed, nextTick, ref, shallowRef, watch } from 'vue';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';
import StudioFrame from '@/components/Studio/StudioFrame.vue';
import ToolFileInput from '@/components/Tools/ToolFileInput.vue';
import ToolOutputView from '@/components/Tools/ToolOutputView.vue';
import ToolResultPanel from '@/components/Tools/ToolResultPanel.vue';
import ToolSegmented from '@/components/Tools/ToolSegmented.vue';
import ToolSettingsSheet from '@/components/Tools/ToolSettingsSheet.vue';
import ToolStage from '@/components/Tools/ToolStage.vue';
import ToolUnsavedNotice from '@/components/Tools/ToolUnsavedNotice.vue';
import WatermarkForm from '@/components/Tools/WatermarkForm.vue';
import WatermarkPills, { type WatermarkControl } from '@/components/Tools/WatermarkPills.vue';
import WatermarkStage, { type WatermarkView } from '@/components/Tools/WatermarkStage.vue';

import { useFailureReset } from '@/composables/useFailureReset';
import { useMediaCost } from '@/composables/useMediaCost';
import { useMediaJob } from '@/composables/useMediaJob';
import { useOutputDownload } from '@/composables/useOutputDownload';
import { usePageSeo } from '@/composables/usePageSeo';
import { useHandoffPreload } from '@/composables/useStudioHandoff';
import { useStudioLayout } from '@/composables/useStudioLayout';
import { useStudioLibrary } from '@/composables/useStudioLibrary';
import { type UploadedFile, useToolVideoUpload } from '@/composables/useToolVideoUpload';
import { useTrackArrival } from '@/composables/useTrackArrival';
import { useUnsavedResultsStore } from '@/stores/unsavedResults';

const ENDPOINT = '/generate/tools/image-watermark';
const STUDIO = 'tools';
const FEATURE = FeatureType.WATERMARK_IMAGE;
const ACTION_LABEL = 'Watermark';
const EMPTY_DESCRIPTION = 'Add an image and the text for your watermark.';
const IMAGE_REQUIRED_REASON = 'Add an image first.';
const TEXT_REQUIRED_REASON = 'Enter the watermark text.';
const UPLOADING_REASON = 'Wait for your image to finish uploading.';
const REASON_ID = 'watermark-reason';
const SHEET_ID = 'watermark-settings';
/** The outputs pane is a fixed 22.5rem column; the stage takes the rest. */
const STAGE_COLUMN = { '--tw-composer-width': 'calc(100% - 22.5rem)' };
const CONTROL_SELECTOR: Record<WatermarkControl, string> = {
  text: '[data-testid="watermark-text"]',
  position: '[role="radio"][aria-checked="true"]',
  size: '[data-testid="watermark-scale"]',
};

const [DefineStage, ReuseStage] = createReusableTemplate();

usePageSeo({
  title: 'Image watermark – Visual AI',
  description: 'Stamp your own text on an image and download the result.',
  path: '/tools/image-watermark',
});

// ---- photo and mark ---------------------------------------------------------------------------
const image = ref<UploadedFile | null>(null);
// Held here, not in the input: the photo has to outlive the switch from first run to split.
const upload = useToolVideoUpload('tool-image', image);
const handoff = useHandoffPreload({ assetType: 'image', purpose: 'tool-image', target: image });
const text = ref('');
const position = ref<ImageWatermarkPosition>('bottom-right');
const scale = ref<number>(IMAGE_WATERMARK_SCALE.default);
const opacity = ref<number>(IMAGE_WATERMARK_OPACITY.default);
/** An empty field is only called a mistake once something was typed and removed. */
const hasTypedText = ref(false);

const photoUrl = computed(() => upload.pending.value?.previewUrl ?? image.value?.previewUrl ?? '');
const photoName = computed(() => upload.pending.value?.name ?? image.value?.name ?? '');
const textError = computed(() =>
  hasTypedText.value && !text.value.trim() ? TEXT_REQUIRED_REASON : '',
);

// ---- job --------------------------------------------------------------------------------------
const job = useMediaJob();
const unsavedResults = useUnsavedResultsStore();
const { cost } = useMediaCost({ modelKey: 'IMAGE_WATERMARK', input: { kind: 'run' } });
const { count, isLoaded } = useStudioLibrary(FEATURE);

const isUploading = computed(() => upload.isUploading.value || handoff.status.value === 'loading');
const disabledReason = computed(() => {
  if (isUploading.value) return UPLOADING_REASON;
  if (!image.value) return IMAGE_REQUIRED_REASON;
  return text.value.trim() ? '' : TEXT_REQUIRED_REASON;
});
/** A photo that was refused while another one is on the stage has no drop zone to say so. */
const hint = computed(() => (image.value && upload.error.value) || disabledReason.value);

const jobActive = computed(() => job.state.value.phase !== 'idle');
const { state: layout } = useStudioLayout({
  studio: FEATURE,
  generationsCount: count,
  loadComplete: isLoaded,
  jobActive,
});

const view = ref<WatermarkView>('edit');
/** The last finished file; it belongs to the photo it was made from. */
const result = shallowRef<MediaAssetDto | null>(null);
/** An earlier output opened from the pane. */
const viewed = shallowRef<MediaAssetDto | null>(null);
/** The server deletes its copy of the photo when a run completes, so its id works once. */
const spentUploadId = ref('');
let submittedUploadId = '';

const viewOptions = computed(() => [
  { value: 'edit' as const, label: 'Edit' },
  result.value
    ? { value: 'result' as const, label: 'Result' }
    : { value: 'before' as const, label: 'Before' },
]);
const hasMedia = computed(() => Boolean(viewed.value || photoUrl.value));
const stagedOutputId = computed(
  () => viewed.value?.id ?? (view.value === 'result' ? result.value?.id : undefined),
);

function showEditor() {
  viewed.value = null;
  view.value = 'edit';
}

async function generate() {
  if (disabledReason.value || job.isBusy.value || !image.value) return;
  showEditor();
  if (image.value.uploadId === spentUploadId.value && !(await upload.renew())) return;
  submittedUploadId = image.value.uploadId;
  await job.submit(ENDPOINT, {
    uploadId: submittedUploadId,
    watermarkText: text.value.trim(),
    position: position.value,
    scale: scale.value,
    opacity: opacity.value,
  });
}

watch(text, () => {
  hasTypedText.value = true;
});
// The mark is live, so a change always shows the photo it is made on.
watch([text, position, scale, opacity], showEditor);
const { dismissFailure } = useFailureReset(job, [text, position, scale, opacity, photoUrl]);
watch(photoUrl, () => {
  result.value = null;
  showEditor();
});
watch(
  () => (job.state.value.phase === 'succeeded' ? job.state.value.asset : null),
  (asset) => {
    if (!asset) return;
    spentUploadId.value = submittedUploadId;
    result.value = asset;
    unsavedResults.keep(FEATURE, asset);
    viewed.value = null;
    view.value = 'result';
  },
);

const { download } = useOutputDownload();
const outputs = ref<HTMLElement | null>(null);
useTrackArrival({
  state: job.state,
  stage: outputs,
  notice: (asset) => ({
    text: asset.saved ? 'Saved to Library' : 'Your watermarked image is ready',
    action: { label: 'Download', run: () => void download(asset) },
  }),
});

function openOutput(asset: MediaAssetDto) {
  if (job.isBusy.value) return;
  if (job.state.value.phase !== 'succeeded') job.reset();
  // Only the last run still has its photo to compare with.
  const isLastResult = asset.id === result.value?.id;
  viewed.value = isLastResult ? null : asset;
  if (isLastResult) view.value = 'result';
}

/** A deleted output leaves the stage; any other one stays. */
function forget({ id }: MediaAssetDto) {
  if (viewed.value?.id === id) viewed.value = null;
  if (result.value?.id !== id) return;
  result.value = null;
  if (view.value === 'result') view.value = 'edit';
}

function reuse(asset: MediaAssetDto) {
  text.value = asset.prompt ?? '';
  // Reusing the text already in the field changes nothing, but still asks for the editor.
  dismissFailure();
  showEditor();
}

function removePhoto() {
  if (jobActive.value && !job.isBusy.value) job.reset();
  upload.clear();
}

// ---- settings sheet ---------------------------------------------------------------------------
const isSheetOpen = ref(false);

async function openSheet(control: WatermarkControl) {
  isSheetOpen.value = true;
  await nextTick();
  // After the sheet's own focus, which goes to its first control.
  requestAnimationFrame(() => {
    document
      .getElementById(SHEET_ID)
      ?.querySelector<HTMLElement>(CONTROL_SELECTOR[control])
      ?.focus();
  });
}

/** From the error: back to the photo with the text field focused, wherever it lives. */
async function editAfterError() {
  job.reset();
  await nextTick();
  const field = document.querySelector<HTMLElement>(CONTROL_SELECTOR.text);
  if (field) field.focus();
  else await openSheet('text');
}
</script>

<template>
  <!-- One stage for the first run and the split. -->
  <DefineStage>
    <ToolStage
      title="Image watermark"
      lede="Sign your images before you share them."
      :has-media="hasMedia"
      :media-key="viewed?.id ?? photoUrl"
      :state="job.state.value"
      :pending="upload.pending.value"
      :max-upload-bytes="upload.rules.maxBytes"
      job-heading="Placing your watermark"
      job-work-label="Stamping"
      error-heading="The watermark couldn’t be applied."
      edit-label="Edit watermark"
      @retry="generate"
      @edit="editAfterError"
    >
      <template #notice>
        <StudioErrorState
          v-if="handoff.status.value === 'error'"
          :message="handoff.message.value"
          :no-charge="false"
          action-label="Dismiss"
          @action="handoff.dismiss()"
        />
        <ToolUnsavedNotice :tool="FEATURE" :staged-id="stagedOutputId" />
      </template>

      <template #drop>
        <ToolFileInput
          v-model="image"
          :upload="upload"
          variant="stage"
          purpose="tool-image"
          label="Drop a photo to watermark"
          hint="Your mark goes on top. Drag it where it belongs."
          limits="JPG, PNG or WEBP, up to 5 MB"
          button-label="Choose a file"
          test-id="watermark-image"
        />
      </template>

      <template #media>
        <ToolOutputView
          v-if="viewed"
          :asset="viewed"
          :close-label="photoUrl ? 'Back to your photo' : 'Close'"
          @close="viewed = null"
        />
        <div
          v-else
          class="tw-relative tw-h-full tw-w-full"
          @dragover="upload.onDragOver"
          @dragleave="upload.onDragLeave"
          @drop="upload.onDrop"
        >
          <WatermarkStage
            v-model:position="position"
            :src="photoUrl"
            :alt="`Your photo: ${photoName}`"
            :text="text"
            :scale="scale"
            :opacity="opacity"
            :view="view"
            :result-url="result?.url"
            data-testid="watermark-image-thumb"
          />
          <button
            v-if="view !== 'result'"
            type="button"
            data-testid="watermark-image-remove"
            aria-label="Remove photo"
            title="Remove photo"
            class="tw-absolute tw-right-2 tw-top-2 tw-grid tw-size-11 tw-place-items-center tw-rounded-full tw-border-0 tw-bg-[rgb(var(--tw-scrim)/0.62)] tw-p-0 tw-text-[rgb(var(--tw-on-scrim))] tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo hover:tw-bg-[rgb(var(--tw-scrim)/0.75)] active:tw-scale-90 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100"
            @click="removePhoto"
          >
            <svg
              viewBox="0 0 24 24"
              class="tw-size-4"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      </template>

      <template #inspector>
        <WatermarkForm
          v-model:text="text"
          v-model:position="position"
          v-model:scale="scale"
          v-model:opacity="opacity"
          :text-error="textError"
        />
        <div class="tw-ml-auto tw-flex tw-items-center tw-gap-2">
          <ToolSegmented
            v-model="view"
            label="Stage view"
            :options="viewOptions"
            :disabled="!photoUrl || Boolean(viewed) || job.isBusy.value"
          />
          <GenerateButton
            :label="ACTION_LABEL"
            :cost="cost ?? 0"
            :disabled="Boolean(disabledReason)"
            :described-by="hint ? REASON_ID : undefined"
            :busy="job.isBusy.value"
            @generate="generate"
          />
        </div>
      </template>

      <template #pills>
        <WatermarkPills
          :text="text"
          :position="position"
          :expanded="isSheetOpen"
          :panel-id="SHEET_ID"
          @open="openSheet"
        />
        <div class="tw-flex tw-items-center tw-gap-2">
          <ToolSegmented
            v-model="view"
            label="Stage view"
            :options="viewOptions"
            :disabled="!photoUrl || Boolean(viewed) || job.isBusy.value"
          />
          <div class="tw-min-w-0 tw-flex-1">
            <GenerateButton
              block
              :label="ACTION_LABEL"
              :cost="cost ?? 0"
              :disabled="Boolean(disabledReason)"
              :described-by="hint ? REASON_ID : undefined"
              :busy="job.isBusy.value"
              @generate="generate"
            />
          </div>
        </div>
        <ToolSettingsSheet v-model:open="isSheetOpen" title="Watermark" :panel-id="SHEET_ID">
          <WatermarkForm
            v-model:text="text"
            v-model:position="position"
            v-model:scale="scale"
            v-model:opacity="opacity"
            layout="sheet"
            :text-error="textError"
          />
        </ToolSettingsSheet>
      </template>

      <template #hint>
        <!-- Keeps its line, so the page does not move as the reason changes. From 1024px the text
             field is on screen and already says it. -->
        <p
          :id="REASON_ID"
          data-testid="studio-reason"
          class="tw-m-0 tw-min-h-5 tw-text-[0.8125rem] tw-text-ink-muted"
          :class="textError && hint === textError && 'lg:tw-invisible'"
        >
          {{ hint }}
        </p>
      </template>
    </ToolStage>
  </DefineStage>

  <StudioFrame
    :studio="STUDIO"
    :state="layout"
    :mobile-tabs="false"
    :busy="job.isBusy.value"
    :style="STAGE_COLUMN"
    loading-label="Loading your watermarked images"
  >
    <template #hero>
      <div
        class="tw-mx-auto tw-w-full tw-max-w-[67.5rem] tw-px-4 tw-pb-6 tw-pt-4 lg:tw-px-7 lg:tw-pb-10 lg:tw-pt-7"
      >
        <ReuseStage />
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
        <ToolResultPanel
          :feature="FEATURE"
          title="Watermarked"
          :empty-copy="EMPTY_DESCRIPTION"
          saved-copy="Saved to Library under Images."
          :selected-id="stagedOutputId"
          :new-id="result?.id"
          @open="openOutput"
          @deleted="forget"
          @reuse="reuse"
        />
      </div>
    </template>
  </StudioFrame>

  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>
