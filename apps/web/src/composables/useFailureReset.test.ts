import { describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';

import { useFailureReset } from '@/composables/useFailureReset';

function setup(phase: string) {
  const state = ref({ phase });
  const reset = vi.fn(() => {
    state.value = { phase: 'idle' };
  });
  const text = ref('Old text');
  const photo = ref('old.png');
  const { dismissFailure } = useFailureReset({ state, reset }, [text, photo]);
  return { state, reset, text, photo, dismissFailure };
}

describe('useFailureReset', () => {
  it.each(['failed', 'rejected'])('dismisses a %s run when any input changes', async (phase) => {
    const { state, photo } = setup(phase);

    photo.value = 'new.png';
    await nextTick();

    expect(state.value.phase).toBe('idle');
  });

  it.each(['idle', 'submitting', 'queued', 'running', 'succeeded'])(
    'leaves a run that is %s alone',
    async (phase) => {
      const { reset, text } = setup(phase);

      text.value = 'New text';
      await nextTick();

      expect(reset).not.toHaveBeenCalled();
    },
  );

  it('keeps the error while the inputs are unchanged', async () => {
    const { reset, text } = setup('failed');

    text.value = 'Old text';
    await nextTick();

    expect(reset).not.toHaveBeenCalled();
  });

  it('does not cancel a new run started in the same tick as the change', async () => {
    const { state, reset, text } = setup('failed');

    text.value = 'New text';
    state.value = { phase: 'submitting' };
    await nextTick();

    expect(reset).not.toHaveBeenCalled();
  });

  it('dismisses on request, and only a failure', () => {
    const failed = setup('failed');
    const running = setup('running');

    failed.dismissFailure();
    running.dismissFailure();

    expect(failed.reset).toHaveBeenCalledOnce();
    expect(running.reset).not.toHaveBeenCalled();
  });
});
