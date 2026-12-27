<script setup lang="ts">
/**
 * The shot slate: what it starts from, the prompt, its settings, then the draft choice and
 * Generate. The first-run hero and the docked column render this same composer.
 */
import {
  getVideoModelOptions,
  MEDIA_PROMPT_MAX_CHARS,
  type VideoStudioModelKey,
} from '@visual-ai/shared';
import { computed, useId, watch } from 'vue';

import GenerateButton from '@/components/Studio/GenerateButton.vue';
import { DOCK_TARGET_ATTR } from '@/components/Studio/studioFrameTokens';
import AudioInput from '@/components/Video/AudioInput.vue';
import DraftToggle from '@/components/Video/DraftToggle.vue';
import ImageInput from '@/components/Video/ImageInput.vue';
import {
  UPLOAD_FAILED_ICON,
  VIDEO_INPUT,
  VIDEO_INPUT_TABS,
  type VideoInputTab,
} from '@/components/Video/videoInputTabs';
import VideoSettings from '@/components/Video/VideoSettings.vue';

import type { ToolVideoUpload } from '@/composables/useToolVideoUpload';

const PROMPT_ID = 'video-prompt';
/** Stays at the foot of the pane while the composer scrolls; the bar replaces it below 1024px. */
const DOCKED_ROW_CLASS =
  'max-lg:tw-hidden lg:tw-sticky lg:-tw-bottom-10 lg:tw-z-10 lg:-tw-mx-7 lg:tw-border-0 lg:tw-border-t lg:tw-border-solid lg:tw-border-hairline lg:tw-bg-canvas lg:tw-px-7 lg:tw-py-3';

const props = withDefaults(
  defineProps<{
    modelKey: VideoStudioModelKey;
    imageUpload: ToolVideoUpload;
    audioUpload: ToolVideoUpload;
    provider?: string;
    cost?: number;
    /** The price depends on audio the server has yet to measure. */
    estimated?: boolean;
    /** Credits a draft saves; undefined when the model has no drafts. */
    draftSaving?: number;
    /** Number of the shot being set up ("Take 25"); 0 hides it while the count is unknown. */
    take?: number;
    /** Centered first-run composer: keeps its own model pill and Generate below 1024px. */
    hero?: boolean;
    busy?: boolean;
    /** Why Generate is blocked; empty means it can run. */
    disabledReason?: string;
    /** What pressing Generate will do next, when that needs saying; read out with the button. */
    notice?: string;
    /** The page's model picker is open. */
    modelExpanded?: boolean;
  }>(),
  {
    provider: '',
    cost: 0,
    estimated: false,
    draftSaving: undefined,
    take: 1,
    hero: false,
    busy: false,
    disabledReason: '',
    notice: '',
    modelExpanded: false,
  },
);

const emit = defineEmits<{ generate: []; 'open-model': [] }>();

const prompt = defineModel<string>('prompt', { required: true });
const durationSec = defineModel<number>('durationSec', { required: true });
const resolution = defineModel<string>('resolution', { required: true });
const useDraft = defineModel<boolean>('useDraft', { default: false });
const inputTab = defineModel<VideoInputTab>('inputTab', { default: VIDEO_INPUT.text });

const reasonId = useId();
const noteId = useId();
const image = computed(() => props.imageUpload.uploaded.value);
const audio = computed(() => props.audioUpload.uploaded.value);
const supportsAudio = computed(() => getVideoModelOptions(props.modelKey)?.supportsAudio ?? false);
const tabs = computed(() =>
  VIDEO_INPUT_TABS.filter(({ value }) => value !== VIDEO_INPUT.audio || supportsAudio.value),
);
const uploadOf = (tab: VideoInputTab) => {
  if (tab === VIDEO_INPUT.image) return props.imageUpload;
  return tab === VIDEO_INPUT.audio ? props.audioUpload : undefined;
};
const isAttached = (tab: VideoInputTab) => Boolean(uploadOf(tab)?.uploaded.value);
const uploadError = (tab: VideoInputTab) =>
  isAttached(tab) ? '' : (uploadOf(tab)?.error.value ?? '');
/** An error drawn in a closed tab is not read out there, so it is announced from here. */
const hiddenError = computed(() =>
  tabs.value
    .filter(({ value }) => value !== inputTab.value && uploadError(value))
    .map(({ value, label }) => `${label}: ${uploadError(value)}`)
    .join(' '),
);

const note = computed(() => {
  if (props.notice) return props.notice;
  return props.draftSaving !== undefined && useDraft.value
    ? `Draft at ${resolution.value}, then render it from the stage`
    : '';
});
/** The notice may already be showing the reason. */
const hasHiddenReason = computed(
  () => Boolean(props.disabledReason) && props.disabledReason !== props.notice,
);
const generateDescription = computed(() => {
  if (hasHiddenReason.value) return reasonId;
  return props.notice ? noteId : undefined;
});

watch(supportsAudio, (isSupported) => {
  if (!isSupported && inputTab.value === VIDEO_INPUT.audio) inputTab.value = VIDEO_INPUT.text;
});
// An image sent here from another studio must be in sight, not behind the Text tab.
watch(image, (next, previous) => {
  if (next && !previous) inputTab.value = VIDEO_INPUT.image;
});
</script>

<template>
  <div class="tw-text-left" data-testid="video-composer">
    <div
      :[DOCK_TARGET_ATTR]="hero ? undefined : ''"
      class="tw-rounded-[1.25rem] tw-bg-canvas tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-border has-[textarea:focus-visible]:tw-outline has-[textarea:focus-visible]:tw-outline-2 has-[textarea:focus-visible]:tw-outline-offset-2 has-[textarea:focus-visible]:tw-outline-accent"
    >
      <div
        class="tab-row tw-flex tw-items-center tw-justify-between tw-gap-3 tw-border-0 tw-border-b tw-border-solid tw-border-hairline tw-px-3 tw-py-2.5"
      >
        <div
          role="group"
          aria-label="Start from"
          class="tw-flex tw-rounded-full tw-bg-surface-2 tw-p-[0.1875rem]"
        >
          <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            :aria-pressed="inputTab === tab.value"
            :data-testid="`video-input-${tab.value}`"
            class="tw-group/tab tw-relative tw-isolate tw-inline-flex tw-h-[1.875rem] tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-full tw-border-0 tw-bg-transparent tw-px-3.5 tw-text-[0.84375rem] tw-font-medium tw-text-ink-muted tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo after:tw-absolute after:tw-inset-x-0 after:-tw-inset-y-[0.4375rem] after:tw-content-[''] hover:tw-text-ink-primary active:tw-scale-[0.96] aria-pressed:tw-text-ink-primary focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 max-sm:tw-px-3"
            @click="inputTab = tab.value"
          >
            <span
              class="tw-absolute tw-inset-0 -tw-z-10 tw-rounded-[inherit] tw-bg-canvas tw-ring-1 tw-ring-inset tw-ring-border tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
              :class="
                inputTab === tab.value
                  ? 'tw-opacity-100'
                  : 'tw-opacity-0 group-hover/tab:tw-opacity-50'
              "
              aria-hidden="true"
            />
            <svg
              viewBox="0 0 24 24"
              class="tw-size-4"
              :class="{ 'tw-text-error': uploadError(tab.value) }"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path :d="uploadError(tab.value) ? UPLOAD_FAILED_ICON : tab.icon" />
            </svg>
            {{ tab.label }}
            <template v-if="isAttached(tab.value)">
              <span class="tw-size-1.5 tw-rounded-full tw-bg-accent" aria-hidden="true" />
              <span class="tw-sr-only">, file attached</span>
            </template>
            <span v-else-if="uploadError(tab.value)" class="tw-sr-only">, file not attached</span>
          </button>
        </div>
        <span
          v-if="take > 0"
          class="take tw-shrink-0 tw-text-eyebrow tw-font-semibold tw-uppercase tw-tabular-nums tw-text-ink-muted"
          data-testid="video-take"
          >Take {{ take }}</span
        >
      </div>

      <div class="tw-px-[1.125rem] tw-pb-2.5 tw-pt-4">
        <label :for="PROMPT_ID" class="tw-sr-only">Describe the scene</label>
        <textarea
          :id="PROMPT_ID"
          v-model="prompt"
          rows="3"
          :maxlength="MEDIA_PROMPT_MAX_CHARS"
          :aria-describedby="`${PROMPT_ID}-count`"
          placeholder="Describe the shot: subject, motion, camera, light"
          class="tw-block tw-w-full tw-resize-none tw-rounded-none tw-border-0 tw-bg-transparent tw-p-0 tw-text-lg tw-leading-normal tw-text-ink-primary placeholder:tw-text-ink-muted focus-visible:tw-outline-none"
          data-testid="video-prompt"
        />
        <!-- v-show, so an upload or its error survives a look at another tab. -->
        <ImageInput v-show="inputTab === VIDEO_INPUT.image" :upload="imageUpload" class="tw-mt-2" />
        <div v-if="supportsAudio" v-show="inputTab === VIDEO_INPUT.audio" class="tw-mt-2">
          <AudioInput :upload="audioUpload" />
        </div>
        <p
          v-if="estimated"
          class="tw-m-0 tw-mt-2 tw-text-[0.8125rem] tw-text-ink-muted"
          data-testid="video-estimate"
        >
          Estimated cost. The final price follows the length of your audio.
        </p>
        <p
          :id="`${PROMPT_ID}-count`"
          class="tw-m-0 tw-mt-1 tw-text-right tw-text-xs tw-tabular-nums tw-text-ink-muted"
        >
          {{ prompt.length }} / {{ MEDIA_PROMPT_MAX_CHARS }}
        </p>
      </div>

      <VideoSettings
        v-model:duration-sec="durationSec"
        v-model:resolution="resolution"
        class="tw-border-0 tw-border-t tw-border-solid tw-border-hairline tw-px-3 tw-py-2.5"
        :model-key="modelKey"
        :provider="provider"
        :audio-driven="Boolean(audio)"
        :from-image="Boolean(image)"
        :model-expanded="modelExpanded"
        :hero="hero"
        @open-model="emit('open-model')"
      />
    </div>

    <DraftToggle
      v-if="draftSaving !== undefined"
      v-model="useDraft"
      class="tw-my-3"
      :saving="draftSaving"
      :resolution="resolution"
    />

    <p v-if="hiddenError" role="alert" class="tw-sr-only" data-testid="video-hidden-error">
      {{ hiddenError }}
    </p>
    <p v-if="hasHiddenReason" :id="reasonId" class="tw-sr-only" data-testid="video-disabled-reason">
      {{ disabledReason }}
    </p>
    <div
      class="tw-flex tw-items-center tw-justify-between tw-gap-x-5 tw-gap-y-2"
      :class="[
        hero ? 'max-lg:tw-flex-wrap' : DOCKED_ROW_CLASS,
        { 'tw-mt-3': draftSaving === undefined },
      ]"
      data-testid="video-action-row"
    >
      <GenerateButton
        :class="{ 'max-lg:tw-w-full max-lg:tw-justify-between': hero }"
        :cost="cost"
        :busy="busy"
        :disabled="Boolean(disabledReason)"
        :described-by="generateDescription"
        @generate="emit('generate')"
      />
      <span
        v-if="note"
        :id="noteId"
        class="tw-text-balance tw-text-right tw-text-[0.8125rem]"
        :class="notice ? 'tw-font-medium tw-text-ink-primary' : 'tw-text-ink-muted'"
        data-testid="video-note"
        >{{ note }}</span
      >
    </div>
  </div>
</template>

<style scoped>
.tab-row {
  container-type: inline-size;
}

/* The three tabs need the whole row on the narrowest phones. */
@container (max-width: 18rem) {
  .take {
    display: none;
  }
}
</style>
