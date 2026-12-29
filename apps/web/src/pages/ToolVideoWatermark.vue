<script setup lang="ts">
import { FeatureType, type MediaAssetDto, VIDEO_WATERMARK_SIZE } from '@visual-ai/shared';
import { computed, nextTick, ref, watch } from 'vue';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';
import SizeRuler from '@/components/Tools/SizeRuler.vue';
import StageTransport from '@/components/Tools/StageTransport.vue';
import ToolFileInput from '@/components/Tools/ToolFileInput.vue';
import ToolFrame from '@/components/Tools/ToolFrame.vue';
import ToolResultPanel from '@/components/Tools/ToolResultPanel.vue';
import ToolSettingsSheet from '@/components/Tools/ToolSettingsSheet.vue';
import ToolStage from '@/components/Tools/ToolStage.vue';
import ToolUnsavedNotice from '@/components/Tools/ToolUnsavedNotice.vue';
import ToolVideoStage from '@/components/Tools/ToolVideoStage.vue';
import VideoMark from '@/components/Tools/VideoMark.vue';
import VideoWatermarkForm from '@/components/Tools/VideoWatermarkForm.vue';
import WatermarkFilmstrip from '@/components/Tools/WatermarkFilmstrip.vue';

import { useMediaCost } from '@/composables/useMediaCost';
import { useOutputDownload } from '@/composables/useOutputDownload';
import { usePageSeo } from '@/composables/usePageSeo';
import { useVideoToolRun } from '@/composables/useVideoToolRun';

import { formatTimeCode } from '@/utils/timeCode';

const FEATURE = FeatureType.WATERMARK_VIDEO;
const ACTION_LABEL = 'Watermark';
const TEXT_REQUIRED_REASON = 'Enter the watermark text.';
const REASON_ID = 'video-watermark-reason';
const SHEET_ID = 'video-watermark-settings';
/** The transport, the filmstrip and their gaps. */
const BELOW_STAGE_HEIGHT = '9rem';
const RULER_WIDTH = '4rem';
/** Keeps the pills on one line at 375px. */
const TEXT_PREVIEW_CHARS = 12;
const FIELD_SELECTOR = {
  text: '[data-testid="video-watermark-text"]',
  size: '[data-testid="video-watermark-size"]',
} as const;
type Control = keyof typeof FIELD_SELECTOR;

usePageSeo({
  title: 'Video watermark – Visual AI',
  description: 'Stamp your own text on a video and download the result.',
  path: '/tools/video-watermark',
});

const text = ref('');
const size = ref<number>(VIDEO_WATERMARK_SIZE.default);
/** An empty field is only called a mistake once something was typed and removed. */
const hasTypedText = ref(false);
const textError = computed(() =>
  hasTypedText.value && !text.value.trim() ? TEXT_REQUIRED_REASON : '',
);

const { download } = useOutputDownload();
const tool = useVideoToolRun({
  endpoint: '/generate/tools/video-watermark',
  feature: FEATURE,
  settings: () => ({ watermarkText: text.value.trim(), size: size.value }),
  missing: () => (text.value.trim() ? '' : TEXT_REQUIRED_REASON),
  notice: (asset) => ({
    text: asset.saved ? 'Saved to Library' : 'Your watermarked video is ready',
    action: { label: 'Download', run: () => void download(asset) },
  }),
});
const { video, upload, handoff, job, layout, staged, result, playback, outputs } = tool;
const { hint, disabledReason, sourceUrl, sourceName, hasMedia, isSettled } = tool;
const { size: videoSize, duration, isReady } = playback;
const { cost } = useMediaCost({ modelKey: 'VIDEO_WATERMARK', input: { kind: 'run' } });

const stageSrc = computed(() => staged.value?.url ?? sourceUrl.value);
const sourceChip = computed(() => {
  const seconds = video.value?.durationSec;
  return seconds ? `${sourceName.value}, ${formatTimeCode(seconds)}` : sourceName.value;
});
const mark = computed(() => ({ text: text.value, size: size.value }));
const pills = computed(() => {
  const value = text.value.trim();
  const preview =
    value.length > TEXT_PREVIEW_CHARS ? `${value.slice(0, TEXT_PREVIEW_CHARS).trimEnd()}…` : value;
  return [
    { name: 'Text', label: preview || 'Add text', control: 'text' },
    { name: 'Size', label: `${size.value} px`, control: 'size' },
    { name: 'Text and size', label: 'Settings', control: 'text' },
  ] as const;
});

watch(text, () => {
  hasTypedText.value = true;
});
// The mark is live, so a change always shows the video it is made on.
watch([text, size], tool.showSource);

function reuse(asset: MediaAssetDto) {
  text.value = asset.prompt ?? '';
  // Reusing the text already in the field changes nothing, but still asks for the editor.
  tool.dismissFailure();
  tool.showSource();
}

const isSheetOpen = ref(false);

async function openSheet(control: Control) {
  isSheetOpen.value = true;
  await nextTick();
  // After the sheet's own focus, which goes to its first control.
  requestAnimationFrame(() => {
    document.getElementById(SHEET_ID)?.querySelector<HTMLElement>(FIELD_SELECTOR[control])?.focus();
  });
}

/** From the error: back to the video with the text field focused, wherever it lives. */
async function editAfterError() {
  job.reset();
  await nextTick();
  const field = document.querySelector<HTMLElement>(FIELD_SELECTOR.text);
  if (field) field.focus();
  else await openSheet('text');
}
</script>

<template>
  <ToolFrame
    :state="layout"
    :busy="job.isBusy.value"
    loading-label="Loading your watermarked videos"
  >
    <template #tool>
      <ToolStage
        title="Video watermark"
        lede="Stamp your handle on a video before you post it."
        :has-media="hasMedia"
        :media-key="stageSrc"
        :state="job.state.value"
        :pending="upload.pending.value"
        :max-upload-bytes="upload.rules.maxBytes"
        job-heading="Stamping every frame"
        job-work-label="Stamping"
        error-heading="We couldn’t finish your video."
        edit-label="Edit watermark"
        :below-height="hasMedia ? BELOW_STAGE_HEIGHT : undefined"
        @retry="tool.run"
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
          <ToolUnsavedNotice :tool="FEATURE" :staged-id="staged?.id" />
        </template>

        <template #drop>
          <ToolFileInput
            v-model="video"
            :upload="upload"
            variant="stage"
            icon="video"
            purpose="tool-video"
            label="Drop a video to watermark"
            hint="Your handle is stamped on every frame."
            limits="MP4, MOV or WEBM, up to 100 MB and 2 minutes"
            button-label="Choose a file"
            test-id="video-watermark-file"
          />
        </template>

        <template #media>
          <Transition name="stage-swap">
            <ToolVideoStage
              :key="stageSrc"
              class="!tw-absolute tw-inset-0"
              :src="stageSrc"
              :label="staged ? staged.title : `Your video: ${sourceName}`"
              :playback="playback"
              :aside-width="staged ? undefined : RULER_WIDTH"
              :chip-icon="staged ? 'done' : 'video'"
              :has-action-text="Boolean(staged)"
              :action-label="staged ? (sourceUrl ? 'Back to your video' : 'Close') : 'Remove video'"
              :action-test-id="staged ? 'tool-output-close' : 'video-watermark-file-remove'"
              @action="staged ? tool.showSource() : tool.removeVideo()"
            >
              <template #chip>
                <span v-if="staged" data-testid="video-watermark-result">Watermarked</span>
                <span v-else class="tw-truncate" data-testid="video-watermark-file-detail">{{
                  sourceChip
                }}</span>
              </template>
              <template v-if="!staged" #overlay>
                <VideoMark
                  v-if="videoSize && text.trim()"
                  :text="text"
                  :size="size"
                  :video="videoSize"
                  crop-marks
                />
              </template>
              <template v-if="!staged" #aside>
                <SizeRuler v-if="videoSize" :size="size" :height="videoSize.height" />
              </template>
            </ToolVideoStage>
          </Transition>
        </template>

        <template v-if="hasMedia" #below>
          <StageTransport :playback="playback" :disabled="!isSettled" />
          <!-- Holds its place while the frames are read, so the controls do not move. -->
          <div class="strip-room">
            <WatermarkFilmstrip
              v-if="videoSize && isReady"
              :key="stageSrc"
              :src="stageSrc"
              :video="videoSize"
              :duration-sec="duration || (video?.durationSec ?? 0)"
              :mark="staged ? undefined : mark"
              :caption="
                staged
                  ? 'Five frames from the finished video.'
                  : `Same spot and size on every frame. The video is ${videoSize.height} px tall.`
              "
              :disabled="!isSettled"
              @seek="playback.seek"
            />
          </div>
        </template>

        <template #inspector>
          <VideoWatermarkForm v-model:text="text" v-model:size="size" :text-error="textError" />
          <GenerateButton
            :label="ACTION_LABEL"
            :cost="cost ?? 0"
            :disabled="Boolean(disabledReason)"
            :described-by="hint ? REASON_ID : undefined"
            :busy="job.isBusy.value"
            @generate="tool.run"
          />
        </template>

        <template #pills>
          <div class="tw-flex tw-flex-wrap tw-gap-2" role="group" aria-label="Watermark settings">
            <PillButton
              v-for="pill in pills"
              :key="pill.name"
              :name="pill.name"
              :label="pill.label"
              :expanded="isSheetOpen"
              :aria-controls="SHEET_ID"
              @click="openSheet(pill.control)"
            />
          </div>
          <GenerateButton
            block
            :label="ACTION_LABEL"
            :cost="cost ?? 0"
            :disabled="Boolean(disabledReason)"
            :described-by="hint ? REASON_ID : undefined"
            :busy="job.isBusy.value"
            @generate="tool.run"
          />
          <ToolSettingsSheet v-model:open="isSheetOpen" title="Watermark" :panel-id="SHEET_ID">
            <VideoWatermarkForm
              v-model:text="text"
              v-model:size="size"
              layout="sheet"
              :text-error="textError"
            />
          </ToolSettingsSheet>
        </template>

        <template #hint>
          <!-- Keeps its line, so the page does not move as the reason changes. -->
          <p
            :id="REASON_ID"
            data-testid="studio-reason"
            aria-live="polite"
            class="tw-m-0 tw-min-h-5 tw-text-[0.8125rem] tw-text-ink-muted"
            :class="textError && hint === textError && 'lg:tw-invisible'"
          >
            {{ hint }}
          </p>
        </template>
      </ToolStage>
    </template>

    <template #outputs>
      <div ref="outputs">
        <ToolResultPanel
          :feature="FEATURE"
          title="Watermarked"
          empty-copy="Add a video and the text for your watermark."
          saved-copy="Saved to Library under Videos."
          :selected-id="staged?.id"
          :new-id="result?.id"
          @open="tool.open"
          @deleted="tool.forget"
          @reuse="reuse"
        />
      </div>
    </template>
  </ToolFrame>

  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>

<style scoped>
@media (min-width: 1024px) {
  .strip-room {
    min-height: 4.5rem;
  }
}
</style>
