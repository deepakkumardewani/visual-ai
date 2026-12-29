<script setup lang="ts">
/** What the captions say: a transcript that follows the video on the stage, and the downloads. */
import type { MediaAssetDto } from '@visual-ai/shared';
import { computed, onBeforeUnmount, ref, watch } from 'vue';

import { useOutputDownload } from '@/composables/useOutputDownload';

import { createLogger } from '@/utils/logger';
import { formatTimeCode } from '@/utils/timeCode';
import { parseTranscript } from '@/utils/transcript';

import TranscriptList from './TranscriptList.vue';

const log = createLogger('captionResult');

const TRANSCRIPT_FILE_NAME = 'transcript.txt';
const TRANSCRIPT_MIME = 'text/plain;charset=utf-8';
const COPIED_FLASH_MS = 2000;
const LOAD_FAILED_COPY = 'The transcript could not be loaded. Download it instead.';

const ICON = {
  viewBox: '0 0 24 24',
  class: 'tw-size-4',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.75,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': true,
} as const;
const ACTION_CLASS =
  'action tw-inline-flex tw-h-11 tw-items-center tw-gap-2 tw-rounded-full tw-border tw-border-solid tw-border-border tw-bg-canvas tw-px-3.5 tw-text-[0.8125rem] tw-font-semibold tw-text-ink-primary tw-no-underline tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo motion-reduce:tw-transition-none';

const props = withDefaults(
  defineProps<{
    asset: MediaAssetDto;
    /** Where the video on the stage is, in seconds. */
    currentTime?: number;
  }>(),
  { currentTime: 0 },
);
defineEmits<{ seek: [seconds: number] }>();

const { download } = useOutputDownload();

const raw = ref('');
const transcript = computed(() => parseTranscript(raw.value));
const loadFailed = ref(false);
const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

onBeforeUnmount(() => clearTimeout(copiedTimer));

async function loadTranscript(url: string | undefined) {
  raw.value = '';
  loadFailed.value = false;
  if (!url) return;
  // Another video may have been opened while this one was loading.
  const isCurrent = () => url === props.asset.transcriptUrl;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (isCurrent()) raw.value = text;
  } catch (error) {
    log.warn('transcript load failed', { error });
    if (isCurrent()) loadFailed.value = true;
  }
}

watch(() => props.asset.transcriptUrl, loadTranscript, { immediate: true });

async function copyTranscript() {
  try {
    await navigator.clipboard.writeText(transcript.value.text);
    copied.value = true;
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => (copied.value = false), COPIED_FLASH_MS);
  } catch (error) {
    log.warn('transcript copy failed', { error });
  }
}

function downloadTranscript() {
  const href = URL.createObjectURL(new Blob([transcript.value.text], { type: TRANSCRIPT_MIME }));
  const link = document.createElement('a');
  link.href = href;
  link.download = TRANSCRIPT_FILE_NAME;
  link.click();
  URL.revokeObjectURL(href);
}
</script>

<template>
  <div data-testid="caption-result" class="tw-flex tw-flex-col tw-gap-3">
    <h2
      v-if="asset.transcriptUrl"
      id="transcript-heading"
      class="tw-m-0 tw-flex tw-items-baseline tw-gap-2.5 tw-font-display tw-text-[1.625rem] tw-font-normal tw-text-ink-primary"
    >
      Transcript
      <span
        v-if="asset.durationSec"
        class="tw-font-body tw-text-sm tw-tabular-nums tw-text-ink-muted"
        >{{ formatTimeCode(asset.durationSec) }}</span
      >
    </h2>
    <div class="tw-flex tw-flex-wrap tw-gap-2">
      <template v-if="asset.transcriptUrl">
        <a
          v-if="loadFailed"
          :href="asset.transcriptUrl"
          :download="TRANSCRIPT_FILE_NAME"
          target="_blank"
          rel="noopener"
          :class="ACTION_CLASS"
          data-testid="transcript-download-link"
          >Download transcript</a
        >
        <button
          v-else
          type="button"
          aria-label="Download transcript"
          :class="ACTION_CLASS"
          :disabled="!raw"
          data-testid="transcript-download"
          @click="downloadTranscript"
        >
          <svg v-bind="ICON"><path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14" /></svg>
          Transcript
        </button>
        <button
          type="button"
          :class="ACTION_CLASS"
          :disabled="!raw"
          data-testid="transcript-copy"
          @click="copyTranscript"
        >
          {{ copied ? 'Copied' : 'Copy' }}
        </button>
      </template>
      <button
        type="button"
        aria-label="Download video"
        :class="ACTION_CLASS"
        data-testid="caption-video-download"
        @click="download(asset)"
      >
        <svg v-bind="ICON"><path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 19.5h14" /></svg>
        Video
      </button>
    </div>

    <template v-if="asset.transcriptUrl">
      <TranscriptList
        v-if="transcript.lines.length"
        :key="asset.id"
        :lines="transcript.lines"
        :current-time="currentTime"
        class="-tw-mx-1"
        @seek="$emit('seek', $event)"
      />
      <!-- Interpolation, never v-html: transcript text is untrusted. -->
      <pre
        v-else-if="raw"
        class="tw-m-0 tw-max-h-[22rem] tw-overflow-auto tw-whitespace-pre-wrap tw-font-body tw-text-sm tw-text-ink-primary [overflow-wrap:anywhere]"
        data-testid="transcript-text"
        >{{ transcript.text }}</pre
      >
      <p v-else-if="loadFailed" class="tw-m-0 tw-text-sm tw-text-ink-muted" role="status">
        {{ LOAD_FAILED_COPY }}
      </p>
    </template>
  </div>
</template>

<style scoped>
/* :not(:disabled) rather than :enabled, which never matches the fallback link. */
.action:hover:not(:disabled) {
  background: rgb(var(--tw-surface-2));
}

.action:active:not(:disabled) {
  transform: scale(0.97);
}

.action:focus-visible {
  outline: 2px solid rgb(var(--tw-accent));
  outline-offset: 2px;
}

.action:disabled {
  opacity: 0.5;
}

@media (prefers-reduced-motion: reduce) {
  .action:active:not(:disabled) {
    transform: none;
  }
}
</style>
