import { defineStore } from 'pinia';
import { effectScope, shallowRef, watch, type Ref } from 'vue';

import { useMediaJob } from '@/composables/useMediaJob';

import { useUserStore } from '@/stores/user';

export interface SubmittedRun<TDetails = unknown> {
  prompt: string;
  modelLabel: string;
  /** One per run; keys the pending row and seeds its placeholder cover. */
  jobId: string;
  details?: TDetails;
}

/** A studio's job and what it was started with, owned outside the page that shows them. */
export interface StudioSession {
  job: ReturnType<typeof useMediaJob>;
  submitted: Ref<SubmittedRun>;
  nextJobId: () => string;
  stop: () => void;
}

function createSession(studio: string): StudioSession {
  const scope = effectScope(true);
  let runCount = 0;
  return scope.run(() => ({
    job: useMediaJob(),
    submitted: shallowRef<SubmittedRun>({ prompt: '', modelLabel: '', jobId: '' }),
    nextJobId: () => `${studio}-run-${(runCount += 1)}`,
    stop: () => scope.stop(),
  }))!;
}

/**
 * Keeps a studio's running job alive while the user is elsewhere (R81), so it still arrives in the
 * library and shows again on return without ever being submitted twice. In memory only.
 */
export const useStudioSessionsStore = defineStore('studioSessions', () => {
  const sessions = new Map<string, StudioSession>();
  const userStore = useUserStore();

  function sessionFor(studio: string): StudioSession {
    const session = sessions.get(studio) ?? createSession(studio);
    sessions.set(studio, session);
    return session;
  }

  function drop(studio: string) {
    sessions.get(studio)?.stop();
    sessions.delete(studio);
  }

  /** Called on leaving: a settled job is forgotten, so an old result or error does not return. */
  function release(studio: string) {
    if (!sessions.get(studio)?.job.isBusy.value) drop(studio);
  }

  // Another account in this tab must never see this one's job.
  watch(
    () => userStore.userId,
    (_, previous) => {
      if (previous) for (const studio of [...sessions.keys()]) drop(studio);
    },
  );

  return { sessionFor, release };
});
