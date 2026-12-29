<script setup lang="ts">
import { FeatureType } from '@visual-ai/shared';
import { computed, ref } from 'vue';

import BuyMoreCreditsDialog from '@/components/Dialogs/BuyMoreCreditsDialog.vue';
import LowCreditsDialog from '@/components/Dialogs/LowCreditsDialog.vue';
import GenerateButton from '@/components/Studio/GenerateButton.vue';
import PillButton from '@/components/Studio/PillButton.vue';
import StudioErrorState from '@/components/Studio/StudioErrorState.vue';
import CaptionOverlay from '@/components/Tools/CaptionOverlay.vue';
import CaptionResult from '@/components/Tools/CaptionResult.vue';
import StageTransport from '@/components/Tools/StageTransport.vue';
import ToolFileInput from '@/components/Tools/ToolFileInput.vue';
import ToolFrame from '@/components/Tools/ToolFrame.vue';
import ToolResultPanel from '@/components/Tools/ToolResultPanel.vue';
import ToolSettingsSheet from '@/components/Tools/ToolSettingsSheet.vue';
import ToolSourceFile from '@/components/Tools/ToolSourceFile.vue';
import ToolStage from '@/components/Tools/ToolStage.vue';
import ToolUnsavedNotice from '@/components/Tools/ToolUnsavedNotice.vue';
import ToolVideoStage from '@/components/Tools/ToolVideoStage.vue';

import { useMediaCost } from '@/composables/useMediaCost';
import { useOutputDownload } from '@/composables/useOutputDownload';
import { usePageSeo } from '@/composables/usePageSeo';
import { useVideoToolRun } from '@/composables/useVideoToolRun';

const FEATURE = FeatureType.AUTOCAPTION;
const ACTION_LABEL = 'Add captions';
const REASON_ID = 'autocaption-reason';
const SHEET_ID = 'autocaption-settings';
const FILE_TEST_ID = 'autocaption-file';
/** The transport and its gap. */
const BELOW_STAGE_HEIGHT = '3.625rem';
/** Any length starts a block, so before a video is chosen the badge shows the one-block minimum. */
const MIN_BILLED_SECONDS = 1;
/** The tool takes a video and nothing else, so these are facts, not choices. */
const CAPTION_FACTS = [
  {
    name: 'Caption style',
    value: 'Bold white',
    detail: 'Bold white in the lower third, with the spoken word in yellow.',
  },
  { name: 'Language', value: 'As spoken', detail: 'Captions are in the language spoken.' },
] as const;

usePageSeo({
  title: 'Autocaption – Visual AI',
  description: 'Burn captions into your video and get the transcript.',
  path: '/tools/autocaption',
});

const { download } = useOutputDownload();
const tool = useVideoToolRun({
  endpoint: '/generate/tools/autocaption',
  feature: FEATURE,
  notice: (asset) => ({
    text: asset.transcriptUrl ? 'Captions burned in. Transcript ready.' : 'Captions burned in.',
    action: { label: 'Download', run: () => void download(asset) },
  }),
});
const { video, upload, handoff, job, layout, staged, result, playback, outputs } = tool;
const { hint, disabledReason, sourceUrl, sourceName, hasMedia, isSettled } = tool;
const { currentTime } = playback;
const { cost } = useMediaCost({
  modelKey: 'AUTOCAPTION',
  input: () => ({ kind: 'blocks', videoSec: video.value?.durationSec ?? MIN_BILLED_SECONDS }),
});

const stageSrc = computed(() => staged.value?.url ?? sourceUrl.value);
const isSheetOpen = ref(false);
</script>

<template>
  <ToolFrame :state="layout" :busy="job.isBusy.value" loading-label="Loading your captioned videos">
    <template #tool>
      <ToolStage
        title="Autocaption"
        lede="Burn captions into your video and get the transcript."
        :has-media="hasMedia"
        :media-key="stageSrc"
        :state="job.state.value"
        :pending="upload.pending.value"
        :max-upload-bytes="upload.rules.maxBytes"
        job-heading="Captioning your video"
        job-work-label="Captioning"
        error-heading="We couldn’t caption your video."
        edit-label="Back to your video"
        :below-height="hasMedia ? BELOW_STAGE_HEIGHT : undefined"
        @retry="tool.run"
        @edit="job.reset()"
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
            icon="captions"
            purpose="tool-video"
            label="Drop a video to caption"
            hint="We transcribe the speech and burn captions onto every frame."
            limits="MP4, MOV or WEBM, up to 100 MB and 2 minutes"
            button-label="Choose a file"
            :test-id="FILE_TEST_ID"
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
              :chip-icon="staged ? 'done' : 'captions'"
              :has-action-text="Boolean(staged)"
              :action-label="staged ? (sourceUrl ? 'Back to your video' : 'Close') : 'Remove video'"
              :action-test-id="staged ? 'tool-output-close' : `${FILE_TEST_ID}-remove`"
              @action="staged ? tool.showSource() : tool.removeVideo()"
            >
              <template #chip>{{ staged ? 'Captioned' : 'Caption preview' }}</template>
              <template v-if="!staged" #overlay>
                <CaptionOverlay :current-time="currentTime" />
              </template>
            </ToolVideoStage>
          </Transition>
        </template>

        <template v-if="hasMedia" #below>
          <StageTransport :playback="playback" :disabled="!isSettled" />
        </template>

        <template #inspector>
          <ToolSourceFile
            label="Video"
            :upload="upload"
            :test-id="FILE_TEST_ID"
            :disabled="job.isBusy.value"
            class="tw-min-w-[15rem] tw-max-w-[26rem] tw-flex-1"
          />
          <p
            class="tw-m-0 tw-flex tw-min-h-11 tw-flex-1 tw-items-center tw-self-end tw-text-[0.8125rem] tw-text-ink-muted"
          >
            Set by the tool: bold white, lower third, the spoken word in yellow.
          </p>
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
          <div class="tw-flex tw-items-center tw-justify-between tw-gap-4">
            <dl class="tw-m-0 tw-flex tw-min-w-0 tw-flex-wrap tw-gap-x-6 tw-gap-y-1">
              <div v-for="fact in CAPTION_FACTS" :key="fact.name">
                <dt class="tw-text-xs tw-text-ink-muted">{{ fact.name }}</dt>
                <dd class="tw-m-0 tw-text-sm tw-font-medium tw-text-ink-primary">
                  {{ fact.value }}
                </dd>
              </div>
            </dl>
            <PillButton
              name="Video and captions"
              label="Settings"
              :expanded="isSheetOpen"
              :aria-controls="SHEET_ID"
              @click="isSheetOpen = true"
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
          <ToolSettingsSheet v-model:open="isSheetOpen" title="Captions" :panel-id="SHEET_ID">
            <div class="tw-flex tw-flex-col tw-gap-5">
              <ToolSourceFile
                label="Video"
                :upload="upload"
                :test-id="`${FILE_TEST_ID}-sheet`"
                :disabled="job.isBusy.value"
              />
              <dl class="tw-m-0 tw-flex tw-flex-col tw-gap-4">
                <div v-for="fact in CAPTION_FACTS" :key="fact.name">
                  <dt class="tw-text-[0.78125rem] tw-font-semibold tw-text-ink-muted">
                    {{ fact.name }}
                  </dt>
                  <dd class="tw-m-0 tw-mt-1 tw-text-sm tw-text-ink-primary">{{ fact.detail }}</dd>
                </div>
              </dl>
              <p class="tw-m-0 tw-text-[0.8125rem] tw-text-ink-muted">Both are set by this tool.</p>
            </div>
          </ToolSettingsSheet>
        </template>

        <template #hint>
          <!-- Keeps its line, so the page does not move as the reason changes. From 1024px the
               video field is on screen and already says why a file was refused. -->
          <p
            :id="REASON_ID"
            data-testid="studio-reason"
            aria-live="polite"
            class="tw-m-0 tw-min-h-5 tw-text-[0.8125rem] tw-text-ink-muted"
            :class="upload.error.value && hint === upload.error.value && 'lg:tw-invisible'"
          >
            {{ hint }}
          </p>
        </template>
      </ToolStage>
    </template>

    <template #outputs>
      <div ref="outputs" class="tw-flex tw-flex-col tw-gap-7">
        <CaptionResult
          v-if="staged"
          :asset="staged"
          :current-time="currentTime"
          @seek="playback.seek"
        />
        <section v-else aria-labelledby="transcript-placeholder">
          <h2
            id="transcript-placeholder"
            class="tw-m-0 tw-font-display tw-text-[1.625rem] tw-font-normal tw-text-ink-primary"
          >
            Transcript
          </h2>
          <p
            class="tw-m-0 tw-mt-3 tw-rounded-md tw-border tw-border-solid tw-border-border tw-p-4 tw-text-sm tw-text-ink-muted"
          >
            The transcript appears here once captions are burned in. Choose a line to jump to it.
          </p>
        </section>
        <ToolResultPanel
          :feature="FEATURE"
          title="Captioned before"
          secondary
          empty-copy="Your captioned videos collect here."
          saved-copy="Saved to Library under Videos."
          :selected-id="staged?.id"
          :new-id="result?.id"
          @open="tool.open"
          @deleted="tool.forget"
        />
      </div>
    </template>
  </ToolFrame>

  <BuyMoreCreditsDialog />
  <LowCreditsDialog />
</template>
