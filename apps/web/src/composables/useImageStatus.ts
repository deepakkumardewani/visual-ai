import { ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue';

export type ImageStatus = 'loading' | 'loaded' | 'error';

export interface ImageStatusApi {
  status: Readonly<Ref<ImageStatus>>;
  onLoad: () => void;
  onError: () => void;
}

function initialStatus(src: string | null | undefined): ImageStatus {
  return src ? 'loading' : 'error';
}

/**
 * Tracks one image's lifecycle (loading → loaded | error). A missing `src` is an error right away,
 * so callers can render their placeholder without ever mounting a broken <img>.
 * Bind `onLoad`/`onError` on the <img> itself: the browser queues those events as tasks, so a
 * cached image still reports after Vue has attached the listeners.
 */
export function useImageStatus(src: MaybeRefOrGetter<string | null | undefined>): ImageStatusApi {
  const status = ref<ImageStatus>(initialStatus(toValue(src)));

  watch(
    () => toValue(src),
    (next) => {
      status.value = initialStatus(next);
    },
  );

  return {
    status,
    onLoad: () => {
      status.value = 'loaded';
    },
    onError: () => {
      status.value = 'error';
    },
  };
}
