import { type Ref, watch, type WatchSource } from 'vue';

const FAILED_PHASES: readonly string[] = ['failed', 'rejected'];

interface FailableRun {
  state: Readonly<Ref<{ phase: string }>>;
  reset: () => void;
}

/**
 * An error card, and the "Try again" on it, is about the inputs that were sent. Once any of them
 * changes the card is out of date, so it goes away. A job in flight and a finished one are left
 * alone.
 *
 * Returns the same dismissal, for actions that leave the inputs as they were.
 */
export function useFailureReset(run: FailableRun, inputs: WatchSource[]) {
  function dismissFailure() {
    if (FAILED_PHASES.includes(run.state.value.phase)) run.reset();
  }

  watch(inputs, dismissFailure);

  return { dismissFailure };
}
