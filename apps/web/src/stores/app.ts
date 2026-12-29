import TelemetryDeck from '@telemetrydeck/sdk';
import { useEventSource, useStorage } from '@vueuse/core';
import { defineStore, storeToRefs } from 'pinia';
import { computed, ref, shallowRef, watch } from 'vue';

import type { JobStatus } from '@/types';
import { FeatureType } from '@/types';

import { useFeedbackStore } from '@/stores/feedback';
import { useGenerateStore } from '@/stores/generate';
import { useUserStore } from '@/stores/user';
import { createLogger } from '@/utils/logger';
import {
  isTransformFeature,
  progressUrlForJob,
  type TransformFeature,
} from '@/utils/transformFeatures';

const log = createLogger('app');

export interface Feature {
  title: string;
  available: boolean;
  tooltip?: string;
}

export interface Plan {
  title: string;
  price: string;
  description: string;
  features: Feature[];
  isFree: boolean;
}
/** Trailing action chip on the toast, e.g. "Open" after a save. */
export interface SnackbarAction {
  label: string;
  run: () => void;
}

/** Optional toast extras; cleared whenever the toast hides so they never leak into the next one. */
export interface SnackbarDetail {
  tone?: 'neutral' | 'success';
  action?: SnackbarAction;
}

export const useAppStore = defineStore('app', () => {
  const generateStore = useGenerateStore();
  const userStore = useUserStore();
  const { history, userId } = storeToRefs(userStore);
  const { isLoading, images, imageData } = storeToRefs(generateStore);
  const feature = ref<string>('');
  const tab = ref(1);
  const isDark = useStorage('visual-ai-theme', true);
  const snackbar = ref(false);
  const snackbarTimeout = ref(2000);
  const snackbarText = ref('');
  const snackbarDetail = shallowRef<SnackbarDetail | null>(null);
  watch(snackbar, (shown) => {
    if (!shown) snackbarDetail.value = null;
  });
  const progressUrl = ref('');

  const td = new TelemetryDeck({
    appID: import.meta.env.VITE_TELEMETRYDECK_APP_ID,
    clientUser: '',
  });

  const eventSourceOptions = computed(() => ({
    immediate: false,
    autoReconnect: false,
  }));

  const {
    open: openImageStream,
    close: imageClose,
    data: imgData,
    error: imgError,
  } = useEventSource(progressUrl, [], eventSourceOptions.value);

  const {
    open: upscaleOpen,
    close: upscaleClose,
    data: upscaleData,
    error: upscaleError,
    status: upscaleStatus,
  } = useEventSource(progressUrl, [], eventSourceOptions.value);

  const {
    open: colorizeOpen,
    close: colorizeClose,
    data: colorizeData,
    error: colorizeError,
    status: colorizeStatus,
  } = useEventSource(progressUrl, [], eventSourceOptions.value);

  const {
    open: reviveOpen,
    close: reviveClose,
    data: reviveData,
    error: reviveError,
    status: reviveStatus,
  } = useEventSource(progressUrl, [], eventSourceOptions.value);

  const {
    open: removeBgOpen,
    close: removeBgClose,
    data: removeBgData,
    error: removeBgError,
    status: removeBgStatus,
  } = useEventSource(progressUrl, [], eventSourceOptions.value);

  const transformSources = {
    [FeatureType.UPSCALE]: { open: upscaleOpen, close: upscaleClose, status: upscaleStatus },
    [FeatureType.COLORIZE]: { open: colorizeOpen, close: colorizeClose, status: colorizeStatus },
    [FeatureType.REVIVE]: { open: reviveOpen, close: reviveClose, status: reviveStatus },
    [FeatureType.REMOVE_BG]: { open: removeBgOpen, close: removeBgClose, status: removeBgStatus },
  } satisfies Record<TransformFeature, unknown>;

  /** Job each tool's stream is connected to, so a second open for the same job is a no-op. */
  const openTransformJobs: Partial<Record<TransformFeature, string>> = {};

  /**
   * Connects a tool's progress stream to a job. Re-opening the same job would drop the first
   * connection, and the API deletes the job status when a connection closes.
   */
  function openTransformSource(feature: TransformFeature, jobId: string) {
    const source = transformSources[feature];
    if (openTransformJobs[feature] === jobId && source.status.value !== 'CLOSED') return;
    openTransformJobs[feature] = jobId;
    progressUrl.value = progressUrlForJob(jobId);
    source.open();
  }

  function setFeatureRunning(feature: string, running: boolean) {
    if (feature === FeatureType.IMAGE) {
      isLoading.value = running;
      localStorage.setItem(`${feature}InProgress`, String(running));
      return;
    }
    if (isTransformFeature(feature)) generateStore.setTransformInProgress(feature, running);
  }

  function handleEventSourceData(feature: string, data: JobStatus) {
    generateStore.updateJobProgress(data);

    if (data.status === 'processing') {
      if (!data.image) {
        // The image row drives its own loading state; only tools follow the stream here.
        if (isTransformFeature(feature)) generateStore.setTransformInProgress(feature, true);
      } else {
        setFeatureRunning(feature, false);
        generateStore.clearJobProgress();
        if (isTransformFeature(feature))
          generateStore.recordTransformResult(feature, data.image._id);

        images.value = data.image.images;
        imageData.value = data.image;
        history.value.push(data.image);
        if (data.userCreditsRemaining !== null && data.userCreditsRemaining !== undefined) {
          userStore.setCredits(data.userCreditsRemaining);
        }
      }
    }

    if (data.status === 'completed') {
      closeEventSource(feature);
      generateStore.clearJobProgress();
      // An unsaved (history-cap) result skips the processing step, so finish the tool here too.
      if (isTransformFeature(feature)) {
        generateStore.setTransformInProgress(feature, false);
        generateStore.recordTransformResult(feature, data.image?._id);
      }

      if (data.image) {
        // Guard for payloads without a timestamp: the grid sorts newest-first on createdAt.
        const result = data.image.createdAt ? data.image : { ...data.image, createdAt: new Date() };
        const resultId = result._id;
        // Unsaved (at-cap) results have no _id and must never match each other.
        const historyIndex = resultId ? history.value.findIndex((img) => img._id === resultId) : -1;
        if (historyIndex !== -1) {
          history.value[historyIndex] = result;
        } else {
          history.value.push(result);
        }
        if (feature === FeatureType.IMAGE) {
          images.value = result.images;
          imageData.value = result;
          isLoading.value = false;
          // Resolved lazily: the feedback store reads the generate store, which this store builds on.
          void useFeedbackStore().maybePrompt('generation');
        }
      }
    }

    if (data.status === 'error') {
      closeEventSource(feature);
      setFeatureRunning(feature, false);
      generateStore.setFeatureError(
        feature,
        data.message ?? 'Sorry, there was an error processing your request. Please try again.',
      );
    }
  }

  function imageOpen() {
    // Two jobs can end with the same words, and an unchanged message would go unheard.
    imgData.value = null;
    openImageStream();
  }

  function closeEventSource(feature: string) {
    if (feature === FeatureType.IMAGE) {
      imageClose();
      return;
    }
    if (!isTransformFeature(feature)) return;
    delete openTransformJobs[feature];
    transformSources[feature].close();
  }

  function handleEventSourceError(feature: string, error: unknown) {
    log.error('event source error', { feature, error });
    setFeatureRunning(feature, false);
    closeEventSource(feature);
  }

  function setFeature(id: string) {
    feature.value = id;
  }
  function toggleTheme() {
    isDark.value = !isDark.value;
  }

  function sendSignal(signal: string) {
    if (import.meta.env.VITE_TELEMETRYDECK_DEBUG === 'true') {
      void td.signal(`test_${signal}`, { testMode: true });
      return;
    }

    void td.signal(signal);
  }

  watch(userId, async (newUserId) => {
    td.clientUser = newUserId;
    sendSignal('page_view');
  });

  watch(imgData, (newVal) => {
    if (newVal === null) return;
    handleEventSourceData('image', JSON.parse(newVal as string));
  });

  watch(upscaleData, (newVal) => {
    handleEventSourceData('upscale', JSON.parse(newVal as string));
  });

  watch(colorizeData, (newVal) => {
    handleEventSourceData('colorize', JSON.parse(newVal as string));
  });

  watch(reviveData, (newVal) => {
    handleEventSourceData('revive', JSON.parse(newVal as string));
  });

  watch(removeBgData, (newVal) => {
    handleEventSourceData(FeatureType.REMOVE_BG, JSON.parse(newVal as string));
  });

  watch(
    [imgError, upscaleError, colorizeError, reviveError, removeBgError],
    ([imgErr, upErr, colErr, revErr, remErr]) => {
      if (imgErr) handleEventSourceError(FeatureType.IMAGE, imgErr);
      if (upErr) handleEventSourceError(FeatureType.UPSCALE, upErr);
      if (colErr) handleEventSourceError(FeatureType.COLORIZE, colErr);
      if (revErr) handleEventSourceError(FeatureType.REVIVE, revErr);
      if (remErr) handleEventSourceError(FeatureType.REMOVE_BG, remErr);
    },
  );

  watch(
    isDark,
    (newVal) => {
      document.documentElement.classList.toggle('tw-dark', newVal);
    },
    { immediate: true },
  );
  return {
    setFeature,
    toggleTheme,
    closeEventSource,
    openTransformSource,
    upscaleOpen,
    upscaleClose,
    colorizeOpen,
    colorizeClose,
    reviveOpen,
    reviveClose,
    removeBgOpen,
    removeBgClose,
    sendSignal,
    imageOpen,
    imageClose,
    progressUrl,
    isDark,
    tab,
    snackbar,
    snackbarTimeout,
    snackbarText,
    snackbarDetail,
    feature,
  };
});
