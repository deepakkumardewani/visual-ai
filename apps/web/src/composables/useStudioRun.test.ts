import type { MediaAssetDto } from '@visual-ai/shared';
import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { computed, nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { STUDIO_TAB } from '@/components/Studio/studioFrameTokens';
import { useStudioRun } from '@/composables/useStudioRun';

import { usePlayerStore } from '@/stores/player';

const job = vi.hoisted(() => ({ submit: vi.fn(), retry: vi.fn(), busy: { value: false } }));
const library = vi.hoisted(() => ({ hasFailed: false, count: 0 }));

vi.mock('@/composables/useMediaJob', () => ({
  useMediaJob: () => ({
    state: ref({ phase: 'idle' }),
    isBusy: computed(() => job.busy.value),
    submit: job.submit,
    retry: job.retry,
  }),
}));
vi.mock('@/composables/useStudioLibrary', () => ({
  useStudioLibrary: () => ({
    count: ref(library.count),
    isLoaded: ref(true),
    hasFailed: ref(library.hasFailed),
  }),
}));
vi.mock('@/composables/useTrackArrival', () => ({ useTrackArrival: vi.fn() }));

const ENDPOINT = '/generate/audio/music';

function mountRun({ reason = '', focusComposer = vi.fn() } = {}) {
  let body = { prompt: 'first' };
  let run!: ReturnType<typeof useStudioRun>;
  const wrapper = mount({
    setup() {
      run = useStudioRun({
        studio: 'music',
        endpoint: ENDPOINT,
        disabledReason: reason,
        buildSubmission: () => ({ prompt: body.prompt, modelLabel: 'Lyria 2', body }),
        focusComposer,
      });
      return {};
    },
    template: '<div />',
  });
  const setPrompt = (prompt: string) => {
    body = { prompt };
  };
  return { run, wrapper, setPrompt, focusComposer };
}

const press = (init: KeyboardEventInit) =>
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...init }));

describe('useStudioRun', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    job.busy.value = false;
    library.hasFailed = false;
    library.count = 0;
  });

  it('submits the built body and remembers what the job was started with', () => {
    const { run, wrapper, setPrompt } = mountRun();
    run.generate();
    setPrompt('changed while running');

    expect(job.submit).toHaveBeenCalledExactlyOnceWith(ENDPOINT, { prompt: 'first' });
    expect(run.submitted.value).toEqual({
      prompt: 'first',
      modelLabel: 'Lyria 2',
      jobId: 'music-run-1',
    });
    wrapper.unmount();
  });

  it.each([
    { case: 'there is a reason not to', reason: 'Describe it.', busy: false },
    { case: 'a job is running', reason: '', busy: true },
  ])('does not submit while $case', ({ reason, busy }) => {
    job.busy.value = busy;
    const { run, wrapper } = mountRun({ reason });
    run.generate();
    press({ metaKey: true });
    expect(job.submit).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('retries the same request under a new job id', () => {
    const { run, wrapper, setPrompt } = mountRun();
    run.generate();
    setPrompt('second');
    run.retry();
    expect(job.retry).toHaveBeenCalledOnce();
    expect(run.submitted.value).toMatchObject({ prompt: 'first', jobId: 'music-run-2' });
    wrapper.unmount();
  });

  it('generates on Cmd or Ctrl+Enter, not on a plain Enter', () => {
    const { wrapper } = mountRun();
    press({});
    expect(job.submit).not.toHaveBeenCalled();
    press({ metaKey: true });
    press({ ctrlKey: true });
    expect(job.submit).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it('shows the composer before it moves focus there', async () => {
    let tabAtFocus = '';
    const focusComposer = vi.fn(() => {
      tabAtFocus = run.tab.value;
    });
    const { run, wrapper } = mountRun({ focusComposer });
    run.tab.value = STUDIO_TAB.library;
    const done = run.editInComposer();
    expect(focusComposer).not.toHaveBeenCalled();
    await nextTick();
    await done;
    expect(tabAtFocus).toBe(STUDIO_TAB.create);
    wrapper.unmount();
  });

  it.each([
    { case: 'an empty library', hasFailed: false, count: 0, expected: 'hero' },
    { case: 'saved tracks', hasFailed: false, count: 2, expected: 'split' },
    { case: 'a library that failed to load', hasFailed: true, count: 0, expected: 'split' },
  ])('opens as $expected with $case', ({ hasFailed, count, expected }) => {
    Object.assign(library, { hasFailed, count });
    const { run, wrapper } = mountRun();
    expect(run.layout.value).toBe(expected);
    wrapper.unmount();
  });

  it('plays a finished track in the shared player', () => {
    const { run, wrapper } = mountRun();
    const play = vi.spyOn(usePlayerStore(), 'play').mockResolvedValue(undefined);
    const asset = { id: 'a1', title: 'Rain', type: 'audio', url: 'https://cdn.test/a.mp3' };
    run.playTrack(asset as MediaAssetDto);
    expect(play).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'a1' }));
    wrapper.unmount();
  });
});
