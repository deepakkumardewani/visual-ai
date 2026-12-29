import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, unref } from 'vue';

const appStoreState = {
  sendSignal: vi.fn(),
  closeEventSource: vi.fn(),
  imageOpen: vi.fn(),
  progressUrl: '',
  snackbar: false,
  snackbarText: '',
};

vi.mock('vue-clerk', () => ({
  useUser: () => ({ isLoaded: { value: true }, isSignedIn: { value: true } }),
  useAuth: () => ({ getToken: vi.fn().mockResolvedValue('tok') }),
}));
vi.mock('@telemetrydeck/sdk', () => ({
  default: class TelemetryDeck {
    clientUser = '';
    signal = vi.fn();
  },
}));
vi.mock('@/stores/app', () => ({ useAppStore: () => appStoreState }));
vi.mock('@/composables/useFetch', () => ({ useFetch: vi.fn() }));

import { withSketchGuidance } from '@/components/Tools/sketchStrength';

import { useFailureReset } from '@/composables/useFailureReset';
import { useFetch } from '@/composables/useFetch';
import { LOST_CONNECTION_COPY, useSketchRun } from '@/composables/useSketchRun';

import { useDialogStore } from '@/stores/dialog';
import { useGenerateStore } from '@/stores/generate';
import { useHistoryStore } from '@/stores/history';
import { FeatureType, type IImageObject } from '@/types';

const UPLOAD_PATH = '/generate/reference-images';
const GENERATE_PATH = '/generate/image';
/** Codes the API puts in the body of a refusal. */
const INSUFFICIENT_CREDITS = 'INSUFFICIENT_CREDITS';
const PREMIUM_MODEL_REQUIRES_PRO = 'PREMIUM_MODEL_REQUIRES_PRO';
const MODEL_ERROR = 'The model stopped.';

interface Answer {
  data: { value: unknown };
  error: { value: unknown };
}
const ok = (value: unknown = {}): Answer => ({ data: { value }, error: { value: null } });
const refused = (code?: string): Answer => ({
  data: { value: { code } },
  error: { value: new Error('refused') },
});

let answerUpload: () => Answer | Promise<Answer>;
let answerGenerate: () => Answer | Promise<Answer>;
let uploads: FormData[];
let bodies: Record<string, unknown>[];
let urlCount: number;
const revoke = vi.fn();
const scopes: ReturnType<typeof effectScope>[] = [];

/** The network is the only fake: the shared stores that the run reads are the real ones. */
function fakeNetwork() {
  vi.mocked(useFetch).mockImplementation(((url: string, options: RequestInit) => ({
    json: async () => {
      if (unref(url) === UPLOAD_PATH) {
        uploads.push(options.body as FormData);
        return answerUpload();
      }
      if (unref(url) !== GENERATE_PATH) throw new Error(`unexpected request: ${unref(url)}`);
      bodies.push(JSON.parse(options.body as string));
      return answerGenerate();
    },
  })) as unknown as typeof useFetch);
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  uploads = [];
  bodies = [];
  urlCount = 0;
  answerUpload = () => ok({ urls: ['https://cdn.test/sketch.png'] });
  answerGenerate = () => ok();
  fakeNetwork();
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:sketch-${++urlCount}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(revoke);
});

afterEach(() => {
  scopes.splice(0).forEach((scope) => scope.stop());
  vi.restoreAllMocks();
});

function setup() {
  const scope = effectScope();
  scopes.push(scope);
  return { scope, run: scope.run(useSketchRun)! };
}

function request(prompt = 'a red fox', name = 'sketch.png') {
  return {
    modelId: 'FLUX_BASIC',
    modelName: 'Flux Lightning',
    prompt,
    file: new File(['ink'], name, { type: 'image/png' }),
    mode: 'draw' as const,
  };
}

function picture(id: string | undefined, prompt = 'a red fox'): IImageObject {
  return {
    _id: id,
    prompt,
    featureType: FeatureType.IMAGE,
    images: [{ name: `${id ?? 'unsaved'}.png` }],
  } as unknown as IImageObject;
}

/** What the app store does with each message on the image stream. */
const stream = {
  processing: () => useGenerateStore().updateJobProgress({ status: 'processing' }),
  done(item: IImageObject) {
    const store = useGenerateStore();
    store.imageData = item;
    store.isLoading = false;
  },
  fail(message = MODEL_ERROR) {
    const store = useGenerateStore();
    store.isLoading = false;
    store.errMsg = { ...store.errMsg, [FeatureType.IMAGE]: message };
  },
  drop() {
    useGenerateStore().isLoading = false;
  },
};

/** A response that arrives only when the test says so. */
function defer() {
  let resolve!: (answer: Answer) => void;
  const promise = new Promise<Answer>((done) => (resolve = done));
  return { promise, resolve };
}

const lostConnection = { phase: 'failed', message: LOST_CONNECTION_COPY, noCharge: false };

describe('useSketchRun', () => {
  it('sends the sketch as the reference of a sketch job and listens to that job', async () => {
    const { run } = setup();
    const sent = request();

    run.submit(sent);
    expect(run.state.value).toEqual({ phase: 'submitting' });
    expect(run.isBusy.value).toBe(true);
    await flushPromises();

    expect((uploads[0].get('images') as File).name).toBe(sent.file.name);
    expect(bodies[0]).toMatchObject({
      prompt: 'a red fox',
      modelId: 'FLUX_BASIC',
      source: 'sketch',
      referenceImageUrls: ['https://cdn.test/sketch.png'],
    });
    expect(appStoreState.progressUrl).toContain(`jobId=${String(bodies[0].jobId)}`);
    expect(appStoreState.imageOpen).toHaveBeenCalledOnce();

    stream.processing();
    await nextTick();
    expect(run.state.value.phase).toBe('running');
  });

  it('succeeds with the finished picture and lists it under this session', async () => {
    const { run } = setup();
    run.submit(request());
    await flushPromises();

    stream.done(picture('one', withSketchGuidance('a red fox', 2)));
    await flushPromises();

    expect(run.state.value).toMatchObject({
      phase: 'succeeded',
      asset: { id: 'one', title: 'a red fox', prompt: 'a red fox', saved: true },
    });
    expect(run.isBusy.value).toBe(false);
    expect(useHistoryStore().sketchSessionResults.map(({ _id }) => _id)).toEqual(['one']);
  });

  it('does not call a picture saved when the library had no room for it', async () => {
    const { run } = setup();
    run.submit(request());
    await flushPromises();

    stream.done(picture(undefined));
    await flushPromises();

    expect(run.state.value).toMatchObject({ phase: 'succeeded', asset: { saved: false } });
  });

  it('ignores a second submit while one is on its way', async () => {
    const { run } = setup();
    run.submit(request('first'));
    run.submit(request('second', 'second.png'));
    await flushPromises();

    expect(bodies.map(({ prompt }) => prompt)).toEqual(['first']);
    expect(run.before.value?.url).toBe('blob:sketch-1');
  });
});

describe('useSketchRun after a failure', () => {
  it('reports the reason and that nothing was charged', async () => {
    const { run } = setup();
    run.submit(request());
    await flushPromises();

    stream.fail();
    await flushPromises();

    expect(run.state.value).toEqual({ phase: 'failed', message: MODEL_ERROR, noCharge: true });
    expect(useHistoryStore().sketchSessionResults).toEqual([]);
  });

  it('fails when the sketch itself could not be uploaded, without asking for a picture', async () => {
    answerUpload = () => refused();
    const { run } = setup();

    run.submit(request());
    await flushPromises();

    expect(run.state.value).toMatchObject({ phase: 'failed', noCharge: true });
    expect(bodies).toEqual([]);
  });

  it.each([
    { code: INSUFFICIENT_CREDITS, dialog: 'showLowCreditsDialog' as const },
    { code: PREMIUM_MODEL_REQUIRES_PRO, dialog: 'showPricingDialog' as const },
  ])('goes back to the sketch when $code opens its own dialog', async ({ code, dialog }) => {
    answerGenerate = () => refused(code);
    const { run } = setup();

    run.submit(request());
    await flushPromises();

    expect(useDialogStore()[dialog]).toBe(true);
    expect(run.state.value).toEqual({ phase: 'idle' });
  });

  it('makes no promise about credits when the stream drops', async () => {
    const { run } = setup();
    run.submit(request());
    await flushPromises();

    stream.drop();
    await flushPromises();

    expect(run.state.value).toEqual(lostConnection);
  });

  it('waits for the answer to the request before explaining a closed stream', async () => {
    const answer = defer();
    answerGenerate = () => answer.promise;
    const { run } = setup();
    run.submit(request());
    await flushPromises();

    stream.drop();
    await flushPromises();
    expect(run.state.value.phase).toBe('submitting');

    answer.resolve(refused(INSUFFICIENT_CREDITS));
    await flushPromises();
    expect(run.state.value).toEqual({ phase: 'idle' });
  });

  it('runs again with the new request, under a new job, not the failed one', async () => {
    const { run } = setup();
    const prompt = ref('a red fox');
    useFailureReset(run, [prompt]);
    run.submit(request(prompt.value, 'first.png'));
    await flushPromises();
    stream.fail();
    await flushPromises();

    prompt.value = 'a blue whale';
    await nextTick();
    expect(run.state.value).toEqual({ phase: 'idle' });
    run.submit(request(prompt.value, 'second.png'));
    await flushPromises();

    expect(bodies[1]).toMatchObject({ prompt: 'a blue whale' });
    expect(bodies[1].jobId).not.toBe(bodies[0].jobId);
    expect((uploads[1].get('images') as File).name).toBe('second.png');
    expect(appStoreState.progressUrl).toContain(`jobId=${String(bodies[1].jobId)}`);
  });

  it('hears a second failure that has the same words', async () => {
    const { run } = setup();
    for (const _attempt of ['first', 'second']) {
      run.submit(request());
      await flushPromises();
      expect(run.state.value.phase).toBe('submitting');
      stream.fail();
      await flushPromises();
      expect(run.state.value).toMatchObject({ phase: 'failed', message: MODEL_ERROR });
    }
  });
});

describe('useSketchRun pairing of sketch and picture', () => {
  async function succeedOnce(run: ReturnType<typeof useSketchRun>) {
    run.submit(request('first', 'first.png'));
    await flushPromises();
    stream.done(picture('one'));
    await flushPromises();
  }

  it.each([
    { how: 'fails', end: () => stream.fail() },
    { how: 'drops', end: () => stream.drop() },
  ])('never passes the last picture off as the result of a run that $how', async ({ end }) => {
    const { run } = setup();
    await succeedOnce(run);

    run.submit(request('second', 'second.png'));
    await flushPromises();
    end();
    await flushPromises();

    // `before` is the second sketch by now, so there must be no finished picture to pair it with.
    expect(run.before.value?.url).toBe('blob:sketch-2');
    expect(run.state.value.phase).toBe('failed');
    expect(useHistoryStore().sketchSessionResults.map(({ _id }) => _id)).toEqual(['one']);
  });

  it('pairs the next picture with the sketch it was made from', async () => {
    const { run } = setup();
    await succeedOnce(run);
    expect(run.before.value).toEqual({ url: 'blob:sketch-1', mode: 'draw' });

    run.submit({ ...request('second', 'cat.png'), mode: 'upload' });
    await flushPromises();
    stream.done(picture('two'));
    await flushPromises();

    expect(run.before.value).toEqual({ url: 'blob:sketch-2', mode: 'upload' });
    expect(run.state.value).toMatchObject({ phase: 'succeeded', asset: { id: 'two' } });
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:sketch-1');
    expect(useHistoryStore().sketchSessionResults.map(({ _id }) => _id)).toEqual(['two', 'one']);
  });
});

describe('useSketchRun beside the Create page', () => {
  it('waits for an image started there and never claims it', async () => {
    const { run } = setup();
    useGenerateStore().isLoading = true;

    expect(run.isBlocked.value).toBe(true);
    expect(run.isBusy.value).toBe(false);
    run.submit(request());
    expect(run.state.value).toEqual({ phase: 'idle' });
    expect(run.before.value).toBeNull();

    // Let the run notice the other job start, or its end would go unseen as well.
    await nextTick();
    stream.done(picture('from-create'));
    await flushPromises();

    expect(run.isBlocked.value).toBe(false);
    expect(run.state.value).toEqual({ phase: 'idle' });
    expect(useHistoryStore().sketchSessionResults).toEqual([]);
    expect(bodies).toEqual([]);
  });

  it('is not blocked by its own run', () => {
    const { run } = setup();
    run.submit(request());
    expect(run.isBlocked.value).toBe(false);
  });
});

describe('useSketchRun when the page is left', () => {
  it('frees the sketch and ignores how the job ends', async () => {
    const { scope, run } = setup();
    run.submit(request());
    await flushPromises();

    scope.stop();
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:sketch-1');
    expect(run.before.value).toBeNull();
    stream.done(picture('late'));
    await flushPromises();

    expect(run.state.value.phase).toBe('submitting');
    expect(useHistoryStore().sketchSessionResults).toEqual([]);
  });

  it('drops an ending that was still waiting for its answer', async () => {
    const answer = defer();
    answerGenerate = () => answer.promise;
    const { scope, run } = setup();
    run.submit(request());
    await flushPromises();
    stream.drop();
    await flushPromises();

    scope.stop();
    answer.resolve(refused());
    await flushPromises();

    expect(run.state.value.phase).toBe('submitting');
  });
});
