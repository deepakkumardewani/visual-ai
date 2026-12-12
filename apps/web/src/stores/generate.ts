import { v4 as uuidv4 } from 'uuid';
import { defineStore, storeToRefs } from 'pinia';
import { computed, ref, watch, type Ref } from 'vue';
import { useStorage } from '@vueuse/core';

import type { IGenerateResponse, IImage, IImageObject, ImageBody } from '@/types';
import { FeatureType } from '@/types';

import { useAsideStore } from '@/stores/aside';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

import { useLocal } from '@/composables/local';
import { useFetch } from '@/composables/useFetch';

import { MODEL_REGISTRY, type ModelKey, type StyleId, type EnhanceMode } from '@visual-ai/shared';
import { MODEL_IDS } from '@/utils/constants';
import {
  DEFAULT_OUTPUT_QUALITY,
  outputQualityFromToggle,
  pickSupportedImageFields,
} from '@/utils/modelPayload';
import { createLogger } from '@/utils/logger';
import {
  DEFAULT_UPSCALE_SCALE,
  TRANSFORM_ENDPOINTS,
  TRANSFORM_SIGNALS,
  inProgressStorageKey,
  jobIdStorageKey,
  type TransformFeature,
} from '@/utils/transformFeatures';

import { useAppStore } from './app';

const log = createLogger('generate');

const GENERIC_ERROR = 'Sorry, there was an error processing your request. Please try again.';
const REFERENCE_UPLOAD_ERROR =
  'Could not upload reference images. Please try again or remove them.';

/** Error code the API returns with a 403 when a non-Pro user requests a premium model. */
const PREMIUM_MODEL_REQUIRES_PRO = 'PREMIUM_MODEL_REQUIRES_PRO';

/** Error code the API returns with a 402 when the balance cannot cover the generation. */
const INSUFFICIENT_CREDITS = 'INSUFFICIENT_CREDITS';

type RetryAction = 'generate' | TransformFeature;

const DEFAULT_UPSCALE_OUTPUT_FORMAT = 'jpg';

/** Field values for a generate call that carries none (the model decides which are sent). */
const DEFAULT_ASPECT_RATIO = '16:9';
const DEFAULT_OUTPUT_FORMAT = 'jpg';
const DEFAULT_OUTPUT_COUNT = 1;

/** What a tool job needs; omitted options fall back to each tool's defaults. */
export interface TransformRequest {
  image: File;
  scale?: number;
  outputFormat?: string;
  /** Upscale model key. */
  model?: string;
  /** Colorize model id. */
  modelId?: string;
}

export interface PendingTransform {
  jobId: string;
  /** Object URL of the uploaded file: the pending card's preview and the compare "before". */
  sourceUrl: string;
  scale?: number;
}

interface RetryEntry {
  action: RetryAction;
  payload: unknown;
}

export const useGenerateStore = defineStore('generate', () => {
  const promptText = ref<string>('');
  /** Prompt of the generation currently in flight — drives the pending row caption. */
  const activePrompt = ref<string>('');
  const isLoading = ref(false);
  const isDeleting = ref(false);
  const isFavoriting = ref(false);
  const images = ref<IImage[]>([]);
  const imageData = ref<IImageObject | null>(null);
  /** Per-feature error messages (replaces a single global errMsg string). */
  const errMsg = ref<Partial<Record<string, string>>>({});
  /** Last request params keyed by feature — used by Retry. */
  const retryByFeature = ref<Partial<Record<string, RetryEntry>>>({});
  /** Real SSE job status string when available (e.g. "processing"). */
  const jobStatus = ref<string | null>(null);
  /** Real SSE progress percent when the API provides it. */
  const jobProgress = ref<number | null>(null);
  const deletingImageIds = ref<string[]>([]);
  const upscaleInProgress = ref<boolean>(false);
  const colorizeInProgress = ref<boolean>(false);
  const reviveInProgress = ref<boolean>(false);
  /** Style preset id (persisted) — t2i only */
  const styleId = useStorage<StyleId>('visual-ai-style-id', 'dynamic');
  /** Enhancement mode (persisted) — t2i only */
  const enhanceMode = useStorage<EnhanceMode>('visual-ai-enhance-mode', 'auto');
  const removeBgInProgress = ref<boolean>(false);
  /** The running (or last) job per tool: drives the pending card and the before/after compare. */
  const pendingTransforms = ref<Partial<Record<TransformFeature, PendingTransform>>>({});
  /** Upscale factor per finished result id; the API does not store it on the image. */
  const transformScaleById = ref<Record<string, number>>({});
  const userStore = useUserStore();
  const dialogStore = useDialogStore();
  const appStore = useAppStore();
  const { userId } = storeToRefs(userStore);
  const { setLocal, getLocal, removeLocal } = useLocal();

  /** The result that was dismissed, so a new unsaved result shows its notice again. */
  const dismissedUnsavedResult = ref<IImageObject | null>(null);

  /** An at-cap result is returned without an `_id`: it was never stored and only has the provider URL. */
  const unsavedResult = computed(() =>
    imageData.value && !imageData.value._id ? imageData.value : null,
  );
  const showUnsavedNotice = computed(
    () => unsavedResult.value !== null && unsavedResult.value !== dismissedUnsavedResult.value,
  );

  function dismissUnsavedNotice() {
    dismissedUnsavedResult.value = unsavedResult.value;
  }

  const hasAnyError = computed(() => Object.keys(errMsg.value).length > 0);

  function clearFeatureError(feature: string) {
    if (!(feature in errMsg.value)) return;
    const next = { ...errMsg.value };
    delete next[feature];
    errMsg.value = next;
  }

  function setFeatureError(feature: string, message: string) {
    errMsg.value = { ...errMsg.value, [feature]: message };
    clearJobProgress();
  }

  function rememberRetry(feature: string, action: RetryAction, payload: unknown) {
    retryByFeature.value = {
      ...retryByFeature.value,
      [feature]: {
        action,
        payload:
          payload && typeof payload === 'object'
            ? { ...(payload as Record<string, unknown>) }
            : payload,
      },
    };
  }

  function clearJobProgress() {
    jobStatus.value = null;
    jobProgress.value = null;
  }

  function updateJobProgress(data: { status?: string; progress?: number }) {
    if (typeof data.status === 'string' && data.status.length > 0) {
      jobStatus.value = data.status;
    }
    if (typeof data.progress === 'number' && Number.isFinite(data.progress)) {
      jobProgress.value = data.progress;
    }
  }

  function buildImageGenerateBody(promptOverride?: string): ImageBody {
    const asideStore = useAsideStore();
    const { aspectRatio, noOfOutputs, outputQuality, imageFormat, mode, typingPrompt } =
      storeToRefs(asideStore);
    const jobId = uuidv4();
    const prompt = promptOverride ?? typingPrompt.value;
    return {
      jobId,
      modelId: mode.value.id,
      imageType: aspectRatio.value.type,
      modelName: mode.value.title,
      prompt,
      ...pickSupportedImageFields(mode.value.id, {
        aspectRatio: aspectRatio.value.title,
        outputFormat: imageFormat.value.title.toLowerCase(),
        outputQuality: outputQualityFromToggle(outputQuality.value),
        noOfOutputs: noOfOutputs.value,
      }),
    };
  }

  async function retryFailed(feature: string) {
    let entry = retryByFeature.value[feature];
    if (!entry && feature === FeatureType.IMAGE) {
      const prompt = activePrompt.value || promptText.value;
      if (prompt.trim()) {
        entry = { action: 'generate', payload: buildImageGenerateBody(prompt) };
      }
    }
    if (!entry) {
      log.error('retryFailed: no retry payload', { feature });
      return;
    }
    clearFeatureError(feature);
    switch (entry.action) {
      case 'generate': {
        const payload = entry.payload as ImageBody;
        const jobId = uuidv4();
        const retryPayload = { ...payload, jobId };
        // Match GenerateCTA: open SSE as soon as the retry POST starts, not after it finishes.
        void generateImage(retryPayload);
        appStore.progressUrl = `${import.meta.env.VITE_API_BASEPATH}/progress?jobId=${jobId}`;
        appStore.imageOpen();
        break;
      }
      case FeatureType.UPSCALE:
      case FeatureType.COLORIZE:
      case FeatureType.REMOVE_BG:
      case FeatureType.REVIVE:
        // A fresh jobId: the queue de-duplicates by id, so reusing the failed one never re-runs.
        await startTransform(entry.action, entry.payload as TransformRequest);
        break;
      default:
        log.error('retryFailed: unknown action', { feature, action: entry.action });
    }
  }

  function inferUploadFormat(file: File): string {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'jpg' || ext === 'jpeg') return 'jpg';
    if (ext === 'webp') return 'webp';
    if (ext === 'png') return 'png';
    if (file.type === 'image/jpeg') return 'jpg';
    if (file.type === 'image/webp') return 'webp';
    return 'png';
  }

  /**
   * Uploads staged reference files before generation. Orphaned Cloudinary objects after a
   * failed generation are acceptable — we only send URLs that survive an in-flight remove.
   */
  async function uploadReferenceImagesForGenerate(
    overrideFiles?: File[],
  ): Promise<string[] | null> {
    const asideStore = useAsideStore();
    // A surface that owns its reference (the sketch tool) must not touch the create page's.
    const staged = overrideFiles
      ? overrideFiles.map((file, index) => ({ localId: `override-${index}`, file }))
      : [...asideStore.referenceImages];
    if (!staged.length) return [];

    const uploadBatch = staged.map((item) => ({
      localId: item.localId,
      file: item.file,
    }));

    const formData = new FormData();
    formData.append('userId', userId.value);
    formData.append('feature', 'reference');
    formData.append('format', inferUploadFormat(uploadBatch[0].file));
    for (const { file } of uploadBatch) {
      formData.append('images', file);
    }

    const { data, error } = await useFetch('/generate/reference-images', {
      method: 'POST',
      body: formData,
    }).json<{ urls: string[] }>();

    if (error.value || !data.value?.urls?.length) {
      log.warn('uploadReferenceImagesForGenerate failed', { error: error.value });
      return null;
    }

    const stillPresent = new Set(
      overrideFiles
        ? staged.map((item) => item.localId)
        : asideStore.referenceImages.map((item) => item.localId),
    );
    const urls: string[] = [];
    for (let i = 0; i < uploadBatch.length; i += 1) {
      const { localId } = uploadBatch[i];
      if (!stillPresent.has(localId)) continue;
      const url = data.value.urls[i];
      if (url) urls.push(url);
    }
    return urls;
  }

  async function generateImage(imgData?: ImageBody, referenceFiles?: File[]) {
    appStore.sendSignal('generate_image');
    isLoading.value = true;
    clearFeatureError(FeatureType.IMAGE);
    clearJobProgress();
    if (imgData) rememberRetry(FeatureType.IMAGE, 'generate', imgData);
    activePrompt.value = imgData?.prompt ?? '';
    images.value = [];

    const referenceImageUrls = await uploadReferenceImagesForGenerate(referenceFiles);
    if (referenceImageUrls === null) {
      isLoading.value = false;
      appStore.closeEventSource('image');
      appStore.snackbarText = REFERENCE_UPLOAD_ERROR;
      appStore.snackbar = true;
      setFeatureError(FeatureType.IMAGE, REFERENCE_UPLOAD_ERROR);
      return;
    }

    const url = `/generate/image`;
    const modelId = imgData?.modelId ?? MODEL_REGISTRY.FLUX_BASIC.key;
    // Filtered again here so retried or externally built payloads never send unsupported fields.
    const supported = pickSupportedImageFields(modelId, {
      aspectRatio: imgData?.aspectRatio ?? DEFAULT_ASPECT_RATIO,
      outputFormat: imgData?.outputFormat ?? DEFAULT_OUTPUT_FORMAT,
      outputQuality: imgData?.outputQuality ?? DEFAULT_OUTPUT_QUALITY,
      noOfOutputs: imgData?.noOfOutputs ?? DEFAULT_OUTPUT_COUNT,
    });
    const { error, data } = await useFetch(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          mode: 'cors',
        },
        body: JSON.stringify({
          jobId: imgData?.jobId,
          userId: userId.value,
          // Default model is sourced from MODEL_REGISTRY to keep metadata in sync with the registry
          modelId,
          imageType: imgData?.imageType ?? 'horizontal',
          modelName: imgData?.modelName ?? MODEL_REGISTRY[modelId as ModelKey]?.label,
          prompt: imgData?.prompt ?? '',
          // Fields the model does not support are undefined here, so JSON.stringify drops them.
          numOfOutputs: supported.noOfOutputs,
          outputQuality: supported.outputQuality,
          aspectRatio: supported.aspectRatio,
          outputFormat: supported.outputFormat,
          styleId: styleId.value,
          enhanceMode: enhanceMode.value,
          ...(referenceImageUrls.length ? { referenceImageUrls } : {}),
          ...(imgData?.source ? { source: imgData.source } : {}),
        }),
      },
      // The error body carries the `code` that tells a premium-gate 403 apart from a real failure.
      { updateDataOnError: true },
    ).json<IGenerateResponse & { code?: string; required?: number; available?: number }>();
    if (error.value) {
      isLoading.value = false;
      appStore.closeEventSource('image');
      if (data.value?.code === PREMIUM_MODEL_REQUIRES_PRO) {
        dialogStore.showPricing();
        return;
      }
      if (data.value?.code === INSUFFICIENT_CREDITS) {
        const { required = 0, available = 0 } = data.value;
        dialogStore.showLowCredits({ required, available });
        return;
      }
      log.error('generateImage failed', { error: error.value, jobId: imgData?.jobId });
      setFeatureError(FeatureType.IMAGE, GENERIC_ERROR);
    }
  }

  const transformInProgressRefs: Record<TransformFeature, Ref<boolean>> = {
    [FeatureType.UPSCALE]: upscaleInProgress,
    [FeatureType.COLORIZE]: colorizeInProgress,
    [FeatureType.REMOVE_BG]: removeBgInProgress,
    [FeatureType.REVIVE]: reviveInProgress,
  };

  /** One flag per tool, mirrored to localStorage so a reload can resume the job. */
  function setTransformInProgress(feature: TransformFeature, inProgress: boolean) {
    transformInProgressRefs[feature].value = inProgress;
    setLocal(inProgressStorageKey(feature), inProgress);
  }

  function isTransformInProgress(feature: TransformFeature): boolean {
    return transformInProgressRefs[feature].value;
  }

  function buildTransformForm(
    feature: TransformFeature,
    jobId: string,
    request: TransformRequest,
  ): FormData {
    const formData = new FormData();
    formData.append('feature', feature);
    formData.append('userId', userId.value);
    formData.append('jobId', jobId);
    formData.append('image', request.image);
    if (feature === FeatureType.UPSCALE) {
      formData.append('scale', String(request.scale ?? DEFAULT_UPSCALE_SCALE));
      formData.append('format', inferUploadFormat(request.image));
      formData.append('outputFormat', request.outputFormat ?? DEFAULT_UPSCALE_OUTPUT_FORMAT);
      if (request.model) formData.append('model', request.model);
    }
    if (feature === FeatureType.COLORIZE) {
      formData.append('modelId', request.modelId ?? MODEL_IDS.COLORIZE_ADVANCED);
    }
    return formData;
  }

  function failTransform(feature: TransformFeature, message: string) {
    setTransformInProgress(feature, false);
    appStore.closeEventSource(feature);
    setFeatureError(feature, message);
  }

  function trackPendingTransform(feature: TransformFeature, pending: PendingTransform) {
    const previous = pendingTransforms.value[feature];
    if (previous && previous.sourceUrl !== pending.sourceUrl) {
      URL.revokeObjectURL(previous.sourceUrl);
    }
    pendingTransforms.value = { ...pendingTransforms.value, [feature]: pending };
  }

  /**
   * Single entry point for every image tool (sidebar, chain actions, viewer, retry):
   * shows the pending card, opens the progress stream, then queues the job.
   */
  async function startTransform(feature: TransformFeature, request: TransformRequest) {
    const jobId = uuidv4();
    appStore.sendSignal(TRANSFORM_SIGNALS[feature]);
    images.value = [];
    clearFeatureError(feature);
    clearJobProgress();
    rememberRetry(feature, feature, request);
    trackPendingTransform(feature, {
      jobId,
      sourceUrl: URL.createObjectURL(request.image),
      scale: feature === FeatureType.UPSCALE ? (request.scale ?? DEFAULT_UPSCALE_SCALE) : undefined,
    });
    setTransformInProgress(feature, true);
    setLocal(jobIdStorageKey(feature), jobId);
    appStore.openTransformSource(feature, jobId);

    const { error, data } = await useFetch(
      TRANSFORM_ENDPOINTS[feature],
      { method: 'POST', body: buildTransformForm(feature, jobId, request) },
      { updateDataOnError: true },
    ).json<{ code?: string; required?: number; available?: number }>();
    if (!error.value) return;

    if (data.value?.code === INSUFFICIENT_CREDITS) {
      setTransformInProgress(feature, false);
      appStore.closeEventSource(feature);
      const { required = 0, available = 0 } = data.value;
      dialogStore.showLowCredits({ required, available });
      return;
    }
    log.error('transform failed to start', { feature, jobId, error: error.value });
    failTransform(feature, GENERIC_ERROR);
  }

  /** Reconnects to a job that was still running when the page reloaded. */
  function resumeTransform(feature: TransformFeature) {
    let wasRunning = false;
    let jobId: string | undefined;
    try {
      wasRunning = getLocal(inProgressStorageKey(feature)) === true;
      jobId = getLocal(jobIdStorageKey(feature));
    } catch (err) {
      log.warn('resumeTransform: unreadable saved job, clearing it', { feature, err });
    }
    if (!wasRunning || !jobId) {
      // A flag without a readable job can never resolve; drop it so the tool is usable again.
      removeLocal(inProgressStorageKey(feature));
      removeLocal(jobIdStorageKey(feature));
      transformInProgressRefs[feature].value = false;
      return;
    }
    transformInProgressRefs[feature].value = true;
    appStore.openTransformSource(feature, jobId);
  }

  /** Remembers the upscale factor of a finished job so its card can say "Upscaled 4×". */
  function recordTransformResult(feature: TransformFeature, resultId: string | undefined) {
    const scale = pendingTransforms.value[feature]?.scale;
    if (!resultId || !scale) return;
    transformScaleById.value = { ...transformScaleById.value, [resultId]: scale };
  }

  watch(isLoading, (newVal) => {
    if (newVal) {
      images.value = [];
    }
  });

  return {
    generateImage,
    startTransform,
    resumeTransform,
    setTransformInProgress,
    isTransformInProgress,
    recordTransformResult,
    pendingTransforms,
    transformScaleById,
    clearFeatureError,
    setFeatureError,
    retryFailed,
    updateJobProgress,
    clearJobProgress,
    promptText,
    activePrompt,
    isLoading,
    deletingImageIds,
    isDeleting,
    isFavoriting,
    images,
    imageData,
    upscaleInProgress,
    colorizeInProgress,
    reviveInProgress,
    removeBgInProgress,
    errMsg,
    retryByFeature,
    jobStatus,
    jobProgress,
    hasAnyError,
    unsavedResult,
    showUnsavedNotice,
    dismissUnsavedNotice,
    styleId,
    enhanceMode,
  };
});
