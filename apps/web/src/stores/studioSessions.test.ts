import type { JobStatus, MediaAssetDto } from '@visual-ai/shared';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { computed, nextTick, ref, type Ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useMediaJob } from '@/composables/useMediaJob';
import { useStudioRun } from '@/composables/useStudioRun';

import { useHistoryStore } from '@/stores/history';
import { useUserStore } from '@/stores/user';

interface Stream {
  data: Ref<string | null>;
  close: ReturnType<typeof vi.fn>;
}

const streams = vi.hoisted(() => [] as unknown[]);
const post = vi.hoisted(() => vi.fn());

vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>();
  const { ref: makeRef } = await import('vue');
  return {
    ...actual,
    useEventSource: () => {
      const stream = { data: makeRef(null), error: makeRef(null), open: vi.fn(), close: vi.fn() };
      streams.push(stream);
      return stream;
    },
  };
});
vi.mock('@/composables/useFetch', () => ({
  useFetch: (...args: unknown[]) => ({
    json: async () => {
      post(...args);
      return { data: ref(null), statusCode: ref(202) };
    },
  }),
}));
vi.mock('@/composables/useStudioLibrary', () => ({
  useStudioLibrary: () => ({
    count: computed(() => 0),
    isLoaded: ref(true),
    hasFailed: ref(false),
  }),
}));
vi.mock('@/composables/useTrackArrival', () => ({ useTrackArrival: vi.fn() }));

type Studio = Parameters<typeof useStudioRun>[0]['studio'];

const stream = () => streams.at(-1) as Stream;

function visit(studio: Studio) {
  let run!: ReturnType<typeof useStudioRun>;
  const wrapper = mount({
    setup() {
      run = useStudioRun({
        studio,
        endpoint: `/generate/${studio}`,
        disabledReason: '',
        buildSubmission: () => ({ prompt: 'rain', modelLabel: 'Model', body: { prompt: 'rain' } }),
        focusComposer: vi.fn(),
      });
      return {};
    },
    template: '<div />',
  });
  return { run, leave: () => wrapper.unmount() };
}

async function startAndLeave(studio: Studio) {
  const { run, leave } = visit(studio);
  run.generate();
  await flushPromises();
  const submitted = run.submitted.value;
  leave();
  return submitted;
}

async function progress(status: Partial<JobStatus>) {
  stream().data.value = JSON.stringify(status);
  await nextTick();
}

describe.each(['music', 'song', 'speech', 'video'] as Studio[])(
  'leaving the %s studio while a job runs (R81)',
  (studio) => {
    beforeEach(() => {
      vi.clearAllMocks();
      streams.length = 0;
      setActivePinia(createPinia());
    });

    it('shows the same job on return without submitting it again', async () => {
      const submitted = await startAndLeave(studio);
      const { run, leave } = visit(studio);
      run.generate();
      await flushPromises();

      expect(run.job.isBusy.value).toBe(true);
      expect(run.submitted.value).toEqual(submitted);
      expect(run.layout.value).toBe('split');
      expect(post).toHaveBeenCalledOnce();
      expect(stream().close).not.toHaveBeenCalled();
      leave();
    });

    it('delivers a result to the library while the user is away', async () => {
      await startAndLeave(studio);
      await progress({ status: 'completed', asset: { id: 'new', saved: true } as MediaAssetDto });

      expect(useHistoryStore().mediaAssets.map(({ id }) => id)).toEqual(['new']);
      expect(stream().close).toHaveBeenCalled();
    });

    it('shows an unsaved result from while the user was away, even in an empty studio', async () => {
      await startAndLeave(studio);
      const asset = { id: 'unsaved', saved: false } as MediaAssetDto;
      await progress({ status: 'completed', asset });

      const { run, leave } = visit(studio);
      expect(run.job.state.value).toMatchObject({ phase: 'succeeded', asset });
      expect(run.layout.value).toBe('split');
      leave();
    });

    it('shows a failure from while the user was away, then forgets it', async () => {
      await startAndLeave(studio);
      await progress({ status: 'error', message: 'boom' });
      const back = visit(studio);
      expect(back.run.job.state.value.phase).toBe('failed');
      expect(back.run.layout.value).toBe('split');
      back.leave();

      const later = visit(studio);
      expect(later.run.job.state.value.phase).toBe('idle');
      later.leave();
    });

    it("drops the job when the tab's account changes", async () => {
      useUserStore().userId = 'first';
      await startAndLeave(studio);
      useUserStore().userId = 'second';
      await nextTick();

      expect(stream().close).toHaveBeenCalled();
      const { run, leave } = visit(studio);
      expect(run.job.state.value.phase).toBe('idle');
      leave();
    });
  },
);

describe('a page that runs its own job', () => {
  it('still closes its stream when it unmounts', () => {
    setActivePinia(createPinia());
    const wrapper = mount({
      setup() {
        useMediaJob();
        return {};
      },
      template: '<div />',
    });
    wrapper.unmount();
    expect(stream().close).toHaveBeenCalled();
  });
});
