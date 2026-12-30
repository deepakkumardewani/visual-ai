import type { MediaAssetDto } from '@visual-ai/shared';
import { onKeyStroke } from '@vueuse/core';
import {
  computed,
  nextTick,
  onScopeDispose,
  ref,
  toValue,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue';

import { toPlayerTrack } from '@/components/Library/trackRow';
import {
  STUDIO_TAB,
  type StudioAccent,
  type StudioTab,
} from '@/components/Studio/studioFrameTokens';

import { useStudioLayout } from '@/composables/useStudioLayout';
import { useStudioLibrary } from '@/composables/useStudioLibrary';
import { useTrackArrival, type TrackArrivalOptions } from '@/composables/useTrackArrival';

import { usePlayerStore } from '@/stores/player';
import { useStudioSessionsStore, type SubmittedRun } from '@/stores/studioSessions';

const ERROR_PHASES: readonly string[] = ['failed', 'rejected'];

export interface StudioSubmission<TDetails = undefined> {
  prompt: string;
  modelLabel: string;
  body: Record<string, unknown>;
  /** Anything else the page must still know about this job when the user comes back to it. */
  details?: TDetails;
}

export interface StudioRunOptions<TDetails = undefined> {
  /** Both the frame's name for the studio and the feature its tracks are stored under. */
  studio: StudioAccent & `${MediaAssetDto['feature']}`;
  endpoint: string;
  /** Why Generate is off; empty when it is on. */
  disabledReason: MaybeRefOrGetter<string>;
  /** Read once, when a run starts. */
  buildSubmission: () => StudioSubmission<TDetails>;
  /** Moves focus into the docked composer; runs once its tab is showing. */
  focusComposer: () => void | Promise<void>;
  /** Replaces the "is ready" toast; see useTrackArrival. */
  arrivalNotice?: (
    asset: MediaAssetDto,
    details: TDetails | undefined,
  ) => ReturnType<NonNullable<TrackArrivalOptions['notice']>>;
}

/** One studio visit: its layout, the job it runs and what happens to the result. */
export function useStudioRun<TDetails = undefined>(options: StudioRunOptions<TDetails>) {
  const { studio } = options;
  const player = usePlayerStore();
  // The job belongs to the session, so it survives leaving the studio while it runs (R81).
  const sessions = useStudioSessionsStore();
  const session = sessions.sessionFor(studio);
  const { job } = session;
  onScopeDispose(() => sessions.release(studio));
  /** What the running job was started with; the composer can change meanwhile. */
  const submitted = session.submitted as Ref<SubmittedRun<TDetails>>;
  const isShowingJob = computed(() => {
    const state = job.state.value;
    // An unsaved result exists only in this job: the library never gets it to show (R81).
    const hasUnsavedResult = state.phase === 'succeeded' && !state.asset.saved;
    return job.isBusy.value || ERROR_PHASES.includes(state.phase) || hasUnsavedResult;
  });
  const library = useStudioLibrary(studio as MediaAssetDto['feature']);

  const { state: layout, playIntro } = useStudioLayout({
    studio,
    // A failed load is not an empty studio: the split shows the library's own error and retry.
    generationsCount: () => (library.hasFailed.value ? 1 : library.count.value),
    loadComplete: library.isLoaded,
    jobActive: isShowingJob,
  });
  const tab = ref<StudioTab>(STUDIO_TAB.create);

  const stage = ref<HTMLElement | null>(null);
  useTrackArrival({
    state: job.state,
    stage,
    notice: (asset) => options.arrivalNotice?.(asset, submitted.value.details),
  });

  function generate() {
    if (toValue(options.disabledReason) || job.isBusy.value) return;
    const { body, ...run } = options.buildSubmission();
    submitted.value = { ...run, jobId: session.nextJobId() };
    void job.submit(options.endpoint, body);
  }

  function retry() {
    submitted.value = { ...submitted.value, jobId: session.nextJobId() };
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
