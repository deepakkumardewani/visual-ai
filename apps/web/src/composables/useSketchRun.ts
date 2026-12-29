import type { MediaAssetDto } from '@visual-ai/shared';
import { GENERATION_SOURCE } from '@visual-ai/shared';
import { storeToRefs } from 'pinia';
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue';
import { v4 as uuidv4 } from 'uuid';

import { toVisualAsset } from '@/components/Library/libraryView';
import { stripSketchGuidance } from '@/components/Tools/sketchStrength';

import type { MediaJobState } from '@/composables/useMediaJob';
import type { SketchInputMode } from '@/composables/useSketchInput';

import { useAppStore } from '@/stores/app';
import { useDialogStore } from '@/stores/dialog';
import { useGenerateStore } from '@/stores/generate';
import { useHistoryStore } from '@/stores/history';
import { FeatureType, type IImageObject } from '@/types';

const SKETCH_ASPECT = { type: 'square', title: '1:1' } as const;
const SKETCH_OUTPUT_FORMAT = 'png';
const PROCESSING = 'processing';
/** The stream closed without an answer: the picture may still finish, so no promise about cost. */
export const LOST_CONNECTION_COPY =
  'The connection dropped. If your picture finished, it is in your Library.';

export interface SketchRunRequest {
  modelId: string;
  modelName: string;
  prompt: string;
  file: File;
  mode: SketchInputMode;
}

/** Sketch results are image records; the pane and the stage draw them as assets. */
export function toSketchAsset(item: IImageObject): MediaAssetDto {
  const prompt = stripSketchGuidance(item.prompt);
  return {
    ...toVisualAsset({ kind: 'image', item }),
    title: prompt,
    prompt,
    saved: Boolean(item._id),
  };
}

/**
 * A sketch rides the Create page's image job, whose store is shared by both pages. This follows
 * only the runs started here, in the job shape the tool stage understands.
 */
export function useSketchRun() {
  const appStore = useAppStore();
  const dialogStore = useDialogStore();
  const generateStore = useGenerateStore();
  const historyStore = useHistoryStore();
  const { isLoading, imageData, errMsg, jobStatus } = storeToRefs(generateStore);

  const state = ref<MediaJobState>({ phase: 'idle' });
  /** What the finished picture is compared with: the exact file that was sent. */
  const before = shallowRef<{ url: string; mode: SketchInputMode } | null>(null);
  let previousImage: IImageObject | null = null;
  let posted: Promise<void> = Promise.resolve();
  let latestRun = 0;

  const isBusy = computed(
    () => state.value.phase === 'submitting' || state.value.phase === 'running',
  );
  /** An image started on the Create page: one stream at a time, so this page has to wait. */
  const isBlocked = computed(() => isLoading.value && !isBusy.value);

  function releaseBefore() {
    if (before.value) URL.revokeObjectURL(before.value.url);
    before.value = null;
  }

  function submit(request: SketchRunRequest) {
    if (isLoading.value) return;
    latestRun += 1;
    previousImage = imageData.value;
    releaseBefore();
    before.value = { url: URL.createObjectURL(request.file), mode: request.mode };
    state.value = { phase: 'submitting' };

    const jobId = uuidv4();
    posted = generateStore.generateImage(
      {
        jobId,
        modelId: request.modelId,
        imageType: SKETCH_ASPECT.type,
        modelName: request.modelName,
        prompt: request.prompt,
        noOfOutputs: 1,
        aspectRatio: SKETCH_ASPECT.title,
        outputFormat: SKETCH_OUTPUT_FORMAT,
        // Lets the API 404 sketch generations while the sketch flag is OFF.
        source: GENERATION_SOURCE.SKETCH,
      },
      [request.file],
    );
    appStore.progressUrl = `${import.meta.env.VITE_API_BASEPATH}/progress?jobId=${jobId}`;
    appStore.imageOpen();
  }

  /** The store reports the end of a job by dropping its loading flag; this works out how it ended. */
  async function settle() {
    const run = latestRun;
    const finished = imageData.value;
    if (finished && finished !== previousImage) {
      historyStore.addSketchResult(finished);
      state.value = { phase: 'succeeded', asset: toSketchAsset(finished) };
      return;
    }
    // A refusal is only explained once the request itself has been answered.
    await posted;
    if (run !== latestRun) return;
    const message = errMsg.value[FeatureType.IMAGE];
    if (message) state.value = { phase: 'failed', message, noCharge: true };
    else if (dialogStore.showLowCreditsDialog || dialogStore.showPricingDialog) reset();
    else state.value = { phase: 'failed', message: LOST_CONNECTION_COPY, noCharge: false };
  }

  watch(isLoading, (loading) => {
    if (!loading && isBusy.value) void settle();
  });
  watch(jobStatus, (status) => {
    if (status === PROCESSING && state.value.phase === 'submitting')
      state.value = { phase: 'running', stage: 'composing', elapsedMs: 0 };
  });

  function reset() {
    state.value = { phase: 'idle' };
  }

  onScopeDispose(() => {
    latestRun += 1;
    releaseBefore();
  });

  return { state, before, isBusy, isBlocked, submit, reset };
}
