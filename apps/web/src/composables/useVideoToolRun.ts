import type { MediaAssetDto } from '@visual-ai/shared';
import { computed, ref, shallowRef, watch } from 'vue';

import { useFailureReset } from '@/composables/useFailureReset';
import { type MediaJobState, useMediaJob } from '@/composables/useMediaJob';
import { useStagePlayback } from '@/composables/useStagePlayback';
import { useHandoffPreload } from '@/composables/useStudioHandoff';
import { useStudioLayout } from '@/composables/useStudioLayout';
import { useStudioLibrary } from '@/composables/useStudioLibrary';
import { type UploadedFile, useToolVideoUpload } from '@/composables/useToolVideoUpload';
import { type ArrivalNotice, useTrackArrival } from '@/composables/useTrackArrival';
import { usePlayerStore } from '@/stores/player';
import { useUnsavedResultsStore } from '@/stores/unsavedResults';

const VIDEO_REQUIRED_REASON = 'Add a video first.';
const UPLOADING_REASON = 'Wait for your video to finish uploading.';
/** Nothing covers the stage in these; a run or its error card does in the others. */
const SETTLED_PHASES: readonly MediaJobState['phase'][] = ['idle', 'succeeded', 'insufficient'];

interface VideoToolRunOptions {
  endpoint: string;
  feature: MediaAssetDto['feature'];
  /** What the tool sends besides the video. */
  settings?: () => Record<string, unknown>;
  /** Why the tool cannot run yet, once there is a video. */
  missing?: () => string;
  notice: (asset: MediaAssetDto) => ArrivalNotice;
}

/**
 * One video tool from file to result: the source video, the run, and what the stage shows. The
 * stage holds either the source or one finished file (the last run's, or an earlier one).
 */
export function useVideoToolRun(options: VideoToolRunOptions) {
  const player = usePlayerStore();
  const playback = useStagePlayback();
  const job = useMediaJob();
  const unsavedResults = useUnsavedResultsStore();

  const video = ref<UploadedFile | null>(null);
  // Held here, not in the input: the video has to outlive the switch from first run to split.
  const upload = useToolVideoUpload('tool-video', video);
  const handoff = useHandoffPreload({ assetType: 'video', purpose: 'tool-video', target: video });

  const sourceUrl = computed(
    () => upload.pending.value?.previewUrl ?? video.value?.previewUrl ?? '',
  );
  const sourceName = computed(() => upload.pending.value?.name ?? video.value?.name ?? '');

  const isUploading = computed(
    () => upload.isUploading.value || handoff.status.value === 'loading',
  );
  const disabledReason = computed(() => {
    if (isUploading.value) return UPLOADING_REASON;
    if (!video.value) return VIDEO_REQUIRED_REASON;
    return options.missing?.() ?? '';
  });
  /** A video refused while another one is on the stage has no drop zone to say so. */
  const hint = computed(() => (video.value && upload.error.value) || disabledReason.value);

  /** The last finished file, and the finished file on the stage. */
  const result = shallowRef<MediaAssetDto | null>(null);
  const staged = shallowRef<MediaAssetDto | null>(null);
  const hasMedia = computed(() => Boolean(staged.value || sourceUrl.value));

  const { count, isLoaded } = useStudioLibrary(options.feature);
  const jobActive = computed(() => job.state.value.phase !== 'idle');
  const isSettled = computed(() => SETTLED_PHASES.includes(job.state.value.phase));
  const { state: layout } = useStudioLayout({
    studio: options.feature,
    generationsCount: count,
    loadComplete: isLoaded,
    jobActive,
  });

  /** The server deletes its copy of the video when a run completes, so its id works once. */
  let spentUploadId = '';
  let submittedUploadId = '';

  function showSource() {
    staged.value = null;
  }

  async function run() {
    if (disabledReason.value || job.isBusy.value || !video.value) return;
    showSource();
    playback.pause();
    if (video.value.uploadId === spentUploadId && !(await upload.renew())) return;
    submittedUploadId = video.value.uploadId;
    // Audio and video never overlap: starting a video job ends whatever the mini-player holds.
    player.close();
    await job.submit(options.endpoint, { uploadId: submittedUploadId, ...options.settings?.() });
  }

  function open(asset: MediaAssetDto) {
    if (job.isBusy.value) return;
    if (job.state.value.phase !== 'succeeded') job.reset();
    staged.value = asset;
  }

  /** A deleted output leaves the stage; any other one stays. */
  function forget({ id }: MediaAssetDto) {
    if (result.value?.id === id) result.value = null;
    if (staged.value?.id === id) showSource();
  }

  function removeVideo() {
    if (jobActive.value && !job.isBusy.value) job.reset();
    upload.clear();
  }

  // Compared as text: what matters is whether the request would differ, not which field moved.
  const { dismissFailure } = useFailureReset(job, [
    sourceUrl,
    () => JSON.stringify(options.settings?.()),
  ]);
  watch(sourceUrl, () => {
    result.value = null;
    showSource();
  });
  watch(
    () => (job.state.value.phase === 'succeeded' ? job.state.value.asset : null),
    (asset) => {
      if (!asset) return;
      spentUploadId = submittedUploadId;
      result.value = asset;
      staged.value = asset;
      unsavedResults.keep(options.feature, asset);
    },
  );

  const outputs = ref<HTMLElement | null>(null);
  useTrackArrival({ state: job.state, stage: outputs, notice: options.notice });

  return {
    video,
    upload,
    handoff,
    sourceUrl,
    sourceName,
    disabledReason,
    hint,
    playback,
    job,
    isSettled,
    layout,
    result,
    staged,
    hasMedia,
    outputs,
    run,
    open,
    forget,
    showSource,
    dismissFailure,
    removeVideo,
  };
}

export type VideoToolRun = ReturnType<typeof useVideoToolRun>;
