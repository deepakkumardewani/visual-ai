import { createPinia, setActivePinia } from 'pinia';
import type { MaybeRefOrGetter } from 'vue';
import { unref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendSignal = vi.fn();
const closeEventSource = vi.fn();
const imageOpen = vi.fn();
const openTransformSource = vi.fn();
const appStoreState = {
  sendSignal,
  closeEventSource,
  imageOpen,
  openTransformSource,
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

vi.mock('@/stores/app', () => ({
  useAppStore: () => appStoreState,
}));

vi.mock('@/composables/useFetch', () => ({
  useFetch: vi.fn(),
}));

vi.mock('@/composables/local', () => ({
  useLocal: () => ({
    setLocal: vi.fn(),
    getLocal: vi.fn(),
    removeLocal: vi.fn(),
  }),
}));

import { useFetch } from '@/composables/useFetch';
import { useAsideStore } from '@/stores/aside';
import { useDialogStore } from '@/stores/dialog';
import { useGenerateStore } from '@/stores/generate';
import { useUserStore } from '@/stores/user';
import { FeatureType } from '@/types';
import type { ImageBody } from '@/types';

function fetchUrlString(url: MaybeRefOrGetter<string>): string {
  return String(unref(url));
}

function mockFetchJson(errorValue: unknown = null) {
  vi.mocked(useFetch).mockReturnValue({
    json: async () => ({ data: { value: {} }, error: { value: errorValue } }),
  } as unknown as ReturnType<typeof useFetch>);
}

type MockFetchJsonResult = {
  data: { value: unknown };
  error: { value: unknown };
};

function mockFetchByUrl(
  handler: (url: string) => MockFetchJsonResult | Promise<MockFetchJsonResult>,
) {
  vi.mocked(useFetch).mockImplementation(
    (url) =>
      ({
        json: async () => handler(fetchUrlString(url)),
      }) as unknown as ReturnType<typeof useFetch>,
  );
}

const imageBody: ImageBody = {
  jobId: 'job_1',
  modelId: 'FLUX_BASIC',
  modelName: 'Flux Lightning',
  prompt: 'a red fox',
  noOfOutputs: 2,
  outputQuality: 80,
  aspectRatio: '1:1',
  outputFormat: 'png',
  imageType: 'square',
};

describe('useGenerateStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    useUserStore().userId = 'user_1';
    appStoreState.snackbar = false;
    appStoreState.snackbarText = '';
    mockFetchJson(null);
  });

  it('has correct initial state', () => {
    const store = useGenerateStore();
    expect(store.promptText).toBe('');
    expect(store.activePrompt).toBe('');
    expect(store.isLoading).toBe(false);
    expect(store.images).toEqual([]);
    expect(store.imageData).toBeNull();
    expect(store.errMsg).toEqual({});
    expect(store.hasAnyError).toBe(false);
    expect(store.jobStatus).toBeNull();
    expect(store.jobProgress).toBeNull();
    expect(store.styleId).toBe('dynamic');
    expect(store.enhanceMode).toBe('auto');
  });

  it('setFeatureError and clearFeatureError update errMsg', () => {
    const store = useGenerateStore();
    store.setFeatureError(FeatureType.IMAGE, 'failed');
    expect(store.errMsg.image).toBe('failed');
    expect(store.hasAnyError).toBe(true);
    store.clearFeatureError(FeatureType.IMAGE);
    expect(store.errMsg).toEqual({});
    store.clearFeatureError(FeatureType.IMAGE);
    expect(store.errMsg).toEqual({});
  });

  it('updateJobProgress ignores empty or non-finite values', () => {
    const store = useGenerateStore();
    store.updateJobProgress({ status: '', progress: Number.NaN });
    expect(store.jobStatus).toBeNull();
    expect(store.jobProgress).toBeNull();
    store.updateJobProgress({ status: 'processing', progress: 40 });
    expect(store.jobStatus).toBe('processing');
    expect(store.jobProgress).toBe(40);
    store.clearJobProgress();
    expect(store.jobStatus).toBeNull();
    expect(store.jobProgress).toBeNull();
  });

  it('generateImage posts defaults and remembers retry payload', async () => {
    const store = useGenerateStore();
    store.setFeatureError(FeatureType.IMAGE, 'old');
    await store.generateImage(imageBody);
    expect(sendSignal).toHaveBeenCalledWith('generate_image');
    expect(store.activePrompt).toBe('a red fox');
    expect(store.isLoading).toBe(true);
    expect(store.errMsg.image).toBeUndefined();
    const body = JSON.parse(vi.mocked(useFetch).mock.calls[0][1]!.body as string);
    expect(body).toMatchObject({
      jobId: 'job_1',
      userId: 'user_1',
      modelId: 'FLUX_BASIC',
      outputQuality: 80,
      numOfOutputs: 2,
    });
    expect(body).not.toHaveProperty('source');
  });

  it('generateImage forwards a flagged surface source so the API can gate it', async () => {
    const store = useGenerateStore();
    await store.generateImage({ ...imageBody, source: 'sketch' });
    const body = JSON.parse(vi.mocked(useFetch).mock.calls[0][1]!.body as string);
    expect(body.source).toBe('sketch');
  });

  it('generateImage uses registry defaults when payload fields are omitted', async () => {
    const store = useGenerateStore();
    await store.generateImage();
    const body = JSON.parse(vi.mocked(useFetch).mock.calls[0][1]!.body as string);
    expect(body.modelId).toBe('FLUX_BASIC');
    expect(body.prompt).toBe('');
    expect(body.numOfOutputs).toBe(1);
    expect(body.outputQuality).toBe(70);
    expect(body.modelName).toBe('Flux Dev');
    expect(store.activePrompt).toBe('');
    expect(store.retryByFeature.image).toBeUndefined();
  });

  it('generateImage labels a Flux Schnell job from the registry so its failed card reads "Flux Schnell"', async () => {
    const store = useGenerateStore();
    await store.generateImage({ ...imageBody, modelId: 'FLUX_QUICK', modelName: undefined });
    const body = JSON.parse(vi.mocked(useFetch).mock.calls[0][1]!.body as string);
    expect(body.modelName).toBe('Flux Schnell');
  });

  it('generateImage sends the aspect ratio Flux Schnell supports', async () => {
    const store = useGenerateStore();
    await store.generateImage({ ...imageBody, modelId: 'FLUX_QUICK' });
    const body = JSON.parse(vi.mocked(useFetch).mock.calls[0][1]!.body as string);
    expect(body.aspectRatio).toBe('1:1');
  });

  it('generateImage drops fields an unsupporting model would reject', async () => {
    const store = useGenerateStore();
    await store.generateImage({ ...imageBody, modelId: 'Z_IMAGE_TURBO' });
    const body = JSON.parse(vi.mocked(useFetch).mock.calls[0][1]!.body as string);
    expect(body).not.toHaveProperty('aspectRatio');
    expect(body).not.toHaveProperty('numOfOutputs');
    expect(body).not.toHaveProperty('outputQuality');
    expect(body.outputFormat).toBe('png');
  });

  it('generateImage omits outputQuality for models that do not support it', async () => {
    const store = useGenerateStore();
    await store.generateImage({ ...imageBody, modelId: 'FLUX_PRO' });
    const body = JSON.parse(vi.mocked(useFetch).mock.calls[0][1]!.body as string);
    expect(body.outputQuality).toBeUndefined();
  });

  it('generateImage uploads reference images and sends surviving urls', async () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const aside = useAsideStore();
    aside.addReferenceImage(new File(['a'], 'a.png', { type: 'image/png' }));
    aside.addReferenceImage(new File(['b'], 'b.webp', { type: 'image/webp' }));

    mockFetchByUrl((url) => {
      if (url.includes('reference-images')) {
        aside.removeReferenceImageAt(1);
        return {
          data: { value: { urls: ['https://cdn/a.png', 'https://cdn/b.webp'] } },
          error: { value: null },
        };
      }
      return { data: { value: {} }, error: { value: null } };
    });

    const store = useGenerateStore();
    await store.generateImage(imageBody);

    const refCall = vi
      .mocked(useFetch)
      .mock.calls.find(([path]) => fetchUrlString(path).includes('reference-images'));
    expect(fetchUrlString(refCall?.[0] ?? '')).toBe('/generate/reference-images');
    const form = refCall?.[1]?.body as FormData;
    expect(form.get('feature')).toBe('reference');
    expect(form.get('format')).toBe('png');

    const imageCall = vi.mocked(useFetch).mock.calls.find(([path]) => path === '/generate/image');
    const body = JSON.parse(imageCall?.[1]!.body as string);
    expect(body.referenceImageUrls).toEqual(['https://cdn/a.png']);
  });

  it('generateImage aborts when reference upload returns no urls', async () => {
    useAsideStore().addReferenceImage(new File(['a'], 'photo.jpeg', { type: 'image/jpeg' }));

    mockFetchByUrl((url) => {
      if (url.includes('reference-images')) {
        return { data: { value: { urls: [] } }, error: { value: null } };
      }
      return { data: { value: {} }, error: { value: null } };
    });

    const store = useGenerateStore();
    await store.generateImage(imageBody);

    const refCall = vi
      .mocked(useFetch)
      .mock.calls.find(([path]) => fetchUrlString(path).includes('reference-images'));
    expect(refCall).toBeDefined();
    expect((refCall![1]!.body as FormData).get('format')).toBe('jpg');
    expect(store.errMsg.image).toContain('Could not upload reference images');
    expect(vi.mocked(useFetch).mock.calls.some(([path]) => path === '/generate/image')).toBe(false);
  });

  it('generateImage aborts when reference upload fails', async () => {
    const aside = useAsideStore();
    aside.addReferenceImage(new File(['a'], 'a.png', { type: 'image/png' }));

    mockFetchByUrl((url) => {
      if (url.includes('reference-images')) {
        return { data: { value: null }, error: { value: new Error('upload failed') } };
      }
      return { data: { value: {} }, error: { value: null } };
    });

    const store = useGenerateStore();
    await store.generateImage(imageBody);

    expect(store.isLoading).toBe(false);
    expect(store.errMsg.image).toContain('Could not upload reference images');
    expect(appStoreState.snackbarText).toContain('Could not upload reference images');
    expect(closeEventSource).toHaveBeenCalledWith('image');
    expect(vi.mocked(useFetch).mock.calls.some(([path]) => path === '/generate/image')).toBe(false);
  });

  it('generateImage sets an error and closes the event source on failure', async () => {
    mockFetchJson(new Error('fail'));
    const store = useGenerateStore();
    await store.generateImage(imageBody);
    expect(store.isLoading).toBe(false);
    expect(store.errMsg.image).toContain('Sorry, there was an error');
    expect(closeEventSource).toHaveBeenCalledWith('image');
  });

  it('generateImage opens the pricing dialog on a premium-model 403 without a generic error', async () => {
    vi.mocked(useFetch).mockReturnValue({
      json: async () => ({
        data: { value: { code: 'PREMIUM_MODEL_REQUIRES_PRO' } },
        error: { value: new Error('Forbidden') },
      }),
    } as unknown as ReturnType<typeof useFetch>);
    const store = useGenerateStore();
    const dialogStore = useDialogStore();
    await store.generateImage(imageBody);

    expect(dialogStore.showPricingDialog).toBe(true);
    expect(store.errMsg.image).toBeUndefined();
    expect(store.isLoading).toBe(false);
    expect(closeEventSource).toHaveBeenCalledWith('image');
  });

  it('generateImage keeps the generic error for a non-premium 403', async () => {
    vi.mocked(useFetch).mockReturnValue({
      json: async () => ({
        data: { value: { code: 'SOMETHING_ELSE' } },
        error: { value: new Error('Forbidden') },
      }),
    } as unknown as ReturnType<typeof useFetch>);
    const store = useGenerateStore();
    const dialogStore = useDialogStore();
    await store.generateImage(imageBody);

    expect(dialogStore.showPricingDialog).toBe(false);
    expect(store.errMsg.image).toContain('Sorry, there was an error');
  });

  it('shows the unsaved notice only for a result without an _id', () => {
    const store = useGenerateStore();
    expect(store.showUnsavedNotice).toBe(false);

    store.imageData = { _id: 'img_1', url: 'https://x/saved.png' } as never;
    expect(store.showUnsavedNotice).toBe(false);

    store.imageData = { url: 'https://x/unsaved.png' } as never;
    expect(store.showUnsavedNotice).toBe(true);
  });

  it('dismissUnsavedNotice hides the notice until a new unsaved result arrives', () => {
    const store = useGenerateStore();
    store.imageData = { url: 'https://x/first.png' } as never;
    store.dismissUnsavedNotice();
    expect(store.showUnsavedNotice).toBe(false);

    store.imageData = { url: 'https://x/second.png' } as never;
    expect(store.showUnsavedNotice).toBe(true);
  });

  describe('startTransform', () => {
    const file = new File(['x'], 'a.png', { type: 'image/png' });

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:source');
      URL.revokeObjectURL = vi.fn();
    });

    function sentForm(): FormData {
      return vi.mocked(useFetch).mock.calls[0][1]!.body as FormData;
    }

    it('shows the pending card and opens the stream before the job is queued', async () => {
      const store = useGenerateStore();
      let inProgressWhenPosted = false;
      vi.mocked(useFetch).mockImplementation(() => {
        inProgressWhenPosted = store.removeBgInProgress;
        return { json: async () => ({ data: { value: {} }, error: { value: null } }) } as never;
      });

      await store.startTransform(FeatureType.REMOVE_BG, { image: file });

      expect(inProgressWhenPosted).toBe(true);
      const jobId = sentForm().get('jobId');
      expect(jobId).toBeTruthy();
      expect(openTransformSource).toHaveBeenCalledWith(FeatureType.REMOVE_BG, jobId);
      expect(store.pendingTransforms.remove_bg).toEqual({
        jobId,
        sourceUrl: 'blob:source',
        scale: undefined,
      });
      expect(sendSignal).toHaveBeenCalledWith('remove_bg_image');
      expect(vi.mocked(useFetch).mock.calls[0][0]).toBe('/generate/remove-bg/image');
    });

    it('sends upscale options with defaults and remembers the scale', async () => {
      const store = useGenerateStore();
      await store.startTransform(FeatureType.UPSCALE, {
        image: file,
        scale: 4,
        model: 'UPSCALE_IMAGE',
      });

      const form = sentForm();
      expect(form.get('feature')).toBe('upscale');
      expect(form.get('scale')).toBe('4');
      expect(form.get('format')).toBe('png');
      expect(form.get('outputFormat')).toBe('jpg');
      expect(form.get('model')).toBe('UPSCALE_IMAGE');
      expect(store.pendingTransforms.upscale?.scale).toBe(4);

      store.recordTransformResult(FeatureType.UPSCALE, 'result-1');
      expect(store.transformScaleById['result-1']).toBe(4);
    });

    it('sends the colorize model and every tool its own endpoint and jobId', async () => {
      const store = useGenerateStore();
      await store.startTransform(FeatureType.COLORIZE, { image: file });
      expect(sentForm().get('modelId')).toBe('COLORIZE_ADVANCED');

      await store.startTransform(FeatureType.REVIVE, { image: file });
      const reviveCall = vi.mocked(useFetch).mock.calls[1];
      expect(reviveCall[0]).toBe('/generate/revive/image');
      expect((reviveCall[1]!.body as FormData).get('jobId')).toBeTruthy();
    });

    it('fails visibly when the job cannot be queued', async () => {
      const store = useGenerateStore();
      mockFetchJson({ message: 'boom' });
      await store.startTransform(FeatureType.COLORIZE, { image: file });

      expect(store.colorizeInProgress).toBe(false);
      expect(store.errMsg.colorize).toBeTruthy();
      expect(closeEventSource).toHaveBeenCalledWith(FeatureType.COLORIZE);
    });

    it('opens the low-credits dialog instead of an error when credits ran out', async () => {
      const store = useGenerateStore();
      vi.mocked(useFetch).mockReturnValue({
        json: async () => ({
          data: { value: { code: 'INSUFFICIENT_CREDITS', required: 8, available: 2 } },
          error: { value: 'Payment Required' },
        }),
      } as never);
      await store.startTransform(FeatureType.UPSCALE, { image: file });

      expect(store.upscaleInProgress).toBe(false);
      expect(store.errMsg.upscale).toBeUndefined();
      expect(useDialogStore().showLowCreditsDialog).toBe(true);
    });

    it('retry starts a fresh job for the same file', async () => {
      const store = useGenerateStore();
      await store.startTransform(FeatureType.REMOVE_BG, { image: file });
      const firstJob = sentForm().get('jobId');
      vi.mocked(useFetch).mockClear();

      await store.retryFailed(FeatureType.REMOVE_BG);

      const retryForm = sentForm();
      expect(retryForm.get('image')).toBeInstanceOf(File);
      expect(retryForm.get('jobId')).not.toBe(firstJob);
      expect(store.removeBgInProgress).toBe(true);
      expect(openTransformSource).toHaveBeenLastCalledWith(
        FeatureType.REMOVE_BG,
        retryForm.get('jobId'),
      );
    });
  });

  it('retryFailed rebuilds an image payload from the active prompt when none was stored', async () => {
    mockFetchJson(null);
    const store = useGenerateStore();
    const aside = useAsideStore();
    aside.outputQuality = 50;
    store.activePrompt = 'retry me';
    await store.retryFailed(FeatureType.IMAGE);
    const imageCall = vi.mocked(useFetch).mock.calls.find(([path]) => path === '/generate/image');
    const body = JSON.parse(imageCall?.[1]!.body as string);
    expect(body.outputQuality).toBe(100);
    expect(body.prompt).toBe('retry me');
  });

  it('retryFailed prefers typingPrompt and default output quality from the aside store', async () => {
    mockFetchJson(null);
    const store = useGenerateStore();
    const aside = useAsideStore();
    aside.outputQuality = 0;
    store.promptText = 'typed prompt';
    store.activePrompt = '';
    await store.retryFailed(FeatureType.IMAGE);
    await vi.waitUntil(() =>
      vi.mocked(useFetch).mock.calls.some(([path]) => path === '/generate/image'),
    );
    const body = JSON.parse(
      vi.mocked(useFetch).mock.calls.find(([path]) => path === '/generate/image')?.[1]!
        .body as string,
    );
    expect(body.prompt).toBe('typed prompt');
    expect(body.outputQuality).toBe(70);
  });

  it('skips reference urls removed before upload completes or missing in the response', async () => {
    const aside = useAsideStore();
    aside.addReferenceImage(new File(['a'], 'a.png', { type: 'image/png' }));
    aside.addReferenceImage(new File(['b'], 'b.png', { type: 'image/png' }));

    mockFetchByUrl((url) => {
      if (url.includes('reference-images')) {
        return {
          data: { value: { urls: ['https://cdn/a.png', undefined] } },
          error: { value: null },
        };
      }
      return { data: { value: {} }, error: { value: null } };
    });

    await useGenerateStore().generateImage(imageBody);
    const body = JSON.parse(
      vi.mocked(useFetch).mock.calls.find(([path]) => path === '/generate/image')?.[1]!
        .body as string,
    );
    expect(body.referenceImageUrls).toEqual(['https://cdn/a.png']);
  });

  it('uploads references using webp format inference', async () => {
    const aside = useAsideStore();
    aside.clearReferenceImages();
    aside.addReferenceImage(new File(['w'], 'photo.webp', { type: 'image/webp' }));

    mockFetchByUrl((url) => {
      if (url.includes('reference-images')) {
        return { data: { value: { urls: ['https://cdn/w.webp'] } }, error: { value: null } };
      }
      return { data: { value: {} }, error: { value: null } };
    });

    await useGenerateStore().generateImage(imageBody);
    const refCall = vi
      .mocked(useFetch)
      .mock.calls.find(([path]) => fetchUrlString(path).includes('reference-images'));
    expect(refCall).toBeDefined();
    expect((refCall![1]!.body as FormData).get('format')).toBe('webp');
  });

  it.each([
    ['photo.jpeg', 'application/octet-stream', 'jpg'],
    ['photo.png', 'application/octet-stream', 'png'],
    ['blob', 'image/jpeg', 'jpg'],
    ['blob', 'image/webp', 'webp'],
    ['blob', 'application/octet-stream', 'png'],
  ])('infers upload format for %s (%s) as %s', async (name, type, expected) => {
    const aside = useAsideStore();
    aside.clearReferenceImages();
    aside.addReferenceImage(new File(['x'], name, { type }));

    mockFetchByUrl((url) => {
      if (url.includes('reference-images')) {
        return { data: { value: { urls: ['https://cdn/x'] } }, error: { value: null } };
      }
      return { data: { value: {} }, error: { value: null } };
    });

    await useGenerateStore().generateImage(imageBody);
    const refCall = vi
      .mocked(useFetch)
      .mock.calls.find(([path]) => fetchUrlString(path).includes('reference-images'));
    expect((refCall![1]!.body as FormData).get('format')).toBe(expected);
  });

  it('retryFailed no-ops without a payload and retries remembered actions', async () => {
    const store = useGenerateStore();
    await store.retryFailed(FeatureType.IMAGE);
    expect(useFetch).not.toHaveBeenCalled();

    mockFetchJson(null);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    await store.generateImage(imageBody);
    for (const feature of [
      FeatureType.UPSCALE,
      FeatureType.COLORIZE,
      FeatureType.REMOVE_BG,
      FeatureType.REVIVE,
    ] as const) {
      await store.startTransform(feature, { image: new File(['x'], 'a.png') });
    }

    vi.mocked(useFetch).mockClear();
    await store.retryFailed(FeatureType.IMAGE);
    await store.retryFailed(FeatureType.UPSCALE);
    await store.retryFailed(FeatureType.COLORIZE);
    await store.retryFailed(FeatureType.REMOVE_BG);
    await store.retryFailed(FeatureType.REVIVE);
    expect(useFetch).toHaveBeenCalledTimes(5);

    store.retryByFeature = { image: { action: 'unknown' as never, payload: {} } };
    await store.retryFailed(FeatureType.IMAGE);
  });

  it('clears images whenever isLoading becomes true', async () => {
    const store = useGenerateStore();
    store.images = [{ name: 'old' } as never];
    store.isLoading = true;
    await Promise.resolve();
    expect(store.images).toEqual([]);
  });
});
