import { useEventListener } from '@vueuse/core';
import { computed, readonly, ref, shallowRef, watch } from 'vue';

import { usePlayerStore } from '@/stores/player';

import { createLogger } from '@/utils/logger';

const log = createLogger('stagePlayback');

/** iPhone Safari has no Fullscreen API for elements, only its own call on the video. */
interface IosVideoElement extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void;
}

export interface VideoSize {
  width: number;
  height: number;
}

/** WebM files recorded in a browser report an infinite length. */
const finite = (seconds: number) => (Number.isFinite(seconds) ? seconds : 0);

/**
 * The video on a tool's stage, as state its transport, filmstrip and transcript can share.
 * `ToolVideoStage` attaches the element; everything else reads and steers it from here.
 */
export function useStagePlayback() {
  const player = usePlayerStore();
  const element = shallowRef<HTMLVideoElement | null>(null);
  const isPlaying = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const size = ref<VideoSize | null>(null);
  /** The browser cannot decode the file (some MOV codecs); the tool itself still can. */
  const hasFailed = ref(false);
  const isReady = computed(() => Boolean(size.value) && !hasFailed.value);

  function reset() {
    isPlaying.value = false;
    currentTime.value = 0;
    duration.value = 0;
    size.value = null;
    hasFailed.value = false;
  }

  function attach(video: HTMLVideoElement) {
    reset();
    element.value = video;
  }

  /** A leaving stage can outlive the one replacing it, so only the current element lets go. */
  function detach(video: HTMLVideoElement) {
    if (element.value !== video) return;
    element.value = null;
    reset();
  }

  function pause() {
    element.value?.pause();
  }

  async function play() {
    const video = element.value;
    if (!video) return;
    try {
      await video.play();
    } catch (error) {
      // Pausing before the first frame also rejects; only a real load error is a failure.
      if (video.error) hasFailed.value = true;
      log.warn('stage video could not start', { error });
    }
  }

  function toggle() {
    if (isPlaying.value) pause();
    else void play();
  }

  function seek(seconds: number) {
    if (!element.value) return;
    element.value.currentTime = seconds;
    // Shown at once; the browser reports the seek only when the frame is there.
    currentTime.value = seconds;
  }

  async function enterFullscreen() {
    const video = element.value as IosVideoElement | null;
    if (!video) return;
    try {
      if (video.requestFullscreen) await video.requestFullscreen();
      else video.webkitEnterFullscreen?.();
    } catch (error) {
      log.warn('fullscreen refused', { error });
    }
  }

  useEventListener(element, 'loadedmetadata', () => {
    const video = element.value;
    if (!video) return;
    duration.value = finite(video.duration);
    if (video.videoWidth) size.value = { width: video.videoWidth, height: video.videoHeight };
  });
  useEventListener(element, 'durationchange', () => {
    duration.value = finite(element.value?.duration ?? 0);
  });
  useEventListener(element, ['timeupdate', 'seeked'], () => {
    currentTime.value = element.value?.currentTime ?? 0;
  });
  useEventListener(element, 'play', () => {
    isPlaying.value = true;
    // Audio and video never overlap.
    player.pause();
  });
  useEventListener(element, ['pause', 'ended'], () => {
    isPlaying.value = false;
  });
  useEventListener(element, 'error', () => {
    hasFailed.value = true;
  });

  watch(
    () => player.status,
    (status) => {
      if (status === 'playing') pause();
    },
  );

  return {
    isPlaying: readonly(isPlaying),
    currentTime: readonly(currentTime),
    duration: readonly(duration),
    size: readonly(size),
    hasFailed: readonly(hasFailed),
    isReady,
    attach,
    detach,
    pause,
    toggle,
    seek,
    enterFullscreen,
  };
}

export type StagePlayback = ReturnType<typeof useStagePlayback>;
