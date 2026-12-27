import type { MediaAssetDto } from '@visual-ai/shared';
import { onKeyStroke } from '@vueuse/core';
import { nextTick, ref, toValue, type MaybeRefOrGetter } from 'vue';

import { toPlayerTrack } from '@/components/Library/trackRow';
import {
  STUDIO_TAB,
  type StudioAccent,
  type StudioTab,
} from '@/components/Studio/studioFrameTokens';

import { useMediaJob } from '@/composables/useMediaJob';
import { useStudioLayout } from '@/composables/useStudioLayout';
import { useStudioLibrary } from '@/composables/useStudioLibrary';
import { useTrackArrival, type TrackArrivalOptions } from '@/composables/useTrackArrival';

import { usePlayerStore } from '@/stores/player';

export interface StudioSubmission {
  prompt: string;
  modelLabel: string;
  body: Record<string, unknown>;
}

export interface StudioRunOptions {
  /** Both the frame's name for the studio and the feature its tracks are stored under. */
  studio: StudioAccent & `${MediaAssetDto['feature']}`;
  endpoint: string;
  /** Why Generate is off; empty when it is on. */
  disabledReason: MaybeRefOrGetter<string>;
  /** Read once, when a run starts. */
  buildSubmission: () => StudioSubmission;
  /** Moves focus into the docked composer; runs once its tab is showing. */
  focusComposer: () => void | Promise<void>;
  /** Replaces the "is ready" toast; see useTrackArrival. */
  arrivalNotice?: TrackArrivalOptions['notice'];
}

/** One studio visit: its layout, the job it runs and what happens to the result. */
export function useStudioRun(options: StudioRunOptions) {
  const { studio } = options;
  const player = usePlayerStore();
  const job = useMediaJob();
  const library = useStudioLibrary(studio as MediaAssetDto['feature']);

  const { state: layout, playIntro } = useStudioLayout({
    studio,
    // A failed load is not an empty studio: the split shows the library's own error and retry.
    generationsCount: () => (library.hasFailed.value ? 1 : library.count.value),
    loadComplete: library.isLoaded,
    jobActive: job.isBusy,
  });
  const tab = ref<StudioTab>(STUDIO_TAB.create);

  const stage = ref<HTMLElement | null>(null);
  useTrackArrival({ state: job.state, stage, notice: options.arrivalNotice });

  /** What the running job was started with; the composer can change meanwhile. */
  const submitted = ref({ prompt: '', modelLabel: '', jobId: '' });
  let runCount = 0;

  function nextJobId() {
    runCount += 1;
    return `${studio}-run-${runCount}`;
  }

  function generate() {
    if (toValue(options.disabledReason) || job.isBusy.value) return;
    const { body, prompt, modelLabel } = options.buildSubmission();
    submitted.value = { prompt, modelLabel, jobId: nextJobId() };
    void job.submit(options.endpoint, body);
  }

  function retry() {
    submitted.value = { ...submitted.value, jobId: nextJobId() };
    void job.retry();
  }

  onKeyStroke('Enter', (event) => {
    if (!(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    generate();
  });

  async function editInComposer() {
    tab.value = STUDIO_TAB.create;
    await nextTick();
    await options.focusComposer();
  }

  function playTrack(asset: MediaAssetDto) {
    void player.play(toPlayerTrack(asset));
  }

  return {
    job,
    layout,
    playIntro,
    tab,
    /** Bind to the element that holds the track list. */
    stage,
    submitted,
    generate,
    retry,
    editInComposer,
    playTrack,
  };
}
