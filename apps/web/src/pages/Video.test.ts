import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, reactive, ref } from 'vue';

const { submit, routeQuery } = vi.hoisted(() => ({
  submit: vi.fn(),
  routeQuery: {} as Record<string, string>,
}));

vi.mock('@/composables/useFetch', () => ({ useFetch: vi.fn() }));
vi.mock('@/composables/usePageSeo', () => ({ usePageSeo: vi.fn() }));
vi.mock('@/composables/useMediaDraft', () => ({
  useMediaDraft: () => ({ draft: reactive({ prompt: '' }) }),
}));
vi.mock('@/composables/useMediaJob', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/useMediaJob')>()),
  useMediaJob: () => ({
    state: ref({ phase: 'idle' }),
    isBusy: computed(() => false),
    submit,
    retry: vi.fn(),
    reset: vi.fn(),
  }),
}));
vi.mock('@/composables/useStudioLibrary', () => ({
  useStudioLibrary: () => ({ hasFailed: ref(false), count: ref(1), isLoaded: ref(true) }),
}));
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: routeQuery }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import MobileGenerateBar from '@/components/Studio/MobileGenerateBar.vue';
import VideoComposer from '@/components/Video/VideoComposer.vue';

import { useFetch } from '@/composables/useFetch';
import VideoPage from '@/pages/Video.vue';
import { useUserStore } from '@/stores/user';

const UPLOADING = 'Wait for your file to finish uploading.';
const GENERATE = '[data-testid="studio-generate"]';
const FILES = {
  image: new File([new Uint8Array(4)], 'cat.png', { type: 'image/png' }),
  audio: new File([new Uint8Array(4)], 'beat.mp3', { type: 'audio/mpeg' }),
};

let page: VueWrapper;
let respond: (statusCode: number, data: unknown) => Promise<void>;

function mountPage() {
  page = mount(VideoPage, {
    attachTo: document.body,
    global: {
      stubs: {
        StudioFrame: { template: '<div><slot name="composer" /><slot name="mobile-bar" /></div>' },
        MediaModelPicker: true,
        BuyMoreCreditsDialog: true,
        LowCreditsDialog: true,
        ConfirmChainActionDialog: true,
      },
    },
  });
}

async function startUpload(kind: keyof typeof FILES) {
  const input = page.get(`[data-testid="video-${kind}-input"]`);
  Object.defineProperty(input.element, 'files', { value: [FILES[kind]], configurable: true });
  await input.trigger('change');
}

/** Every way to start a job: the composer's button, the phone bar's and the shortcut. */
async function pressEveryGenerate() {
  await page.getComponent(VideoComposer).get(GENERATE).trigger('click');
  await page.getComponent(MobileGenerateBar).get(GENERATE).trigger('click');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true }));
  await flushPromises();
}

async function expectBlocked() {
  expect(page.get('[data-testid="video-note"]').text()).toBe(UPLOADING);
  expect(page.get('[data-testid="mobile-generate-reason"]').text()).toBe(UPLOADING);
  await pressEveryGenerate();
  expect(submit).not.toHaveBeenCalled();
}

async function expectAllowed() {
  expect(page.text()).not.toContain(UPLOADING);
  await pressEveryGenerate();
  expect(submit).toHaveBeenCalledTimes(3);
}

describe('Video page: Generate while a file uploads', () => {
  beforeEach(async () => {
    setActivePinia(createPinia());
    useUserStore().credits = 500;
    submit.mockReset();
    delete routeQuery.asset;
    URL.createObjectURL = vi.fn(() => 'blob:cat');
    URL.revokeObjectURL = vi.fn();
    vi.mocked(useFetch).mockReturnValue({
      json: () =>
        new Promise((resolve) => {
          respond = async (statusCode, data) => {
            resolve({ data: ref(data), statusCode: ref(statusCode) });
            await flushPromises();
          };
        }),
    } as unknown as ReturnType<typeof useFetch>);
    mountPage();
    await page.get('[data-testid="video-prompt"]').setValue('a red kite');
  });
  afterEach(() => page.unmount());

  it.each(['image', 'audio'] as const)('waits for the %s, then sends it', async (kind) => {
    await startUpload(kind);
    await expectBlocked();

    await respond(200, { uploadId: 'up-1', durationSec: 5 });

    await expectAllowed();
    expect(submit).toHaveBeenLastCalledWith(
      '/generate/video',
      expect.objectContaining({ [`${kind}UploadId`]: 'up-1' }),
    );
  });

  it('is allowed again when the upload fails', async () => {
    await startUpload('image');
    await expectBlocked();

    await respond(500, null);

    await expectAllowed();
  });

  it.each(['image', 'audio'] as const)(
    'says beside every Generate that the %s failed while another tab is open',
    async (kind) => {
      await startUpload(kind);
      await page.get('[data-testid="video-input-text"]').trigger('click');
      await respond(500, null);

      expect(page.get(`[data-testid="video-${kind}-error"]`).isVisible()).toBe(false);
      const notice = `Could not attach your ${kind}.`;
      expect(page.get('[data-testid="video-note"]').text()).toBe(notice);
      expect(page.get('[data-testid="mobile-generate-reason"]').text()).toBe(notice);
      expect(page.get(`[data-testid="video-input-${kind}"]`).text()).toContain('not attached');
      expect(page.get('[data-testid="video-hidden-error"]').attributes('role')).toBe('alert');
    },
  );

  it.each(['image', 'audio'] as const)(
    'stays blocked when a bad file is dropped on an uploading %s',
    async (kind) => {
      await startUpload(kind);
      const zone = page.get(`[data-testid="video-${kind}"] .zone`);
      const wrongFile = kind === 'image' ? FILES.audio : FILES.image;
      await zone.trigger('drop', { dataTransfer: { files: [wrongFile] } });

      expect(zone.text()).toContain('Not added. Wait for this upload.');
      await expectBlocked();

      await respond(200, { uploadId: 'first', durationSec: 5 });
      await expectAllowed();
      expect(submit).toHaveBeenLastCalledWith(
        '/generate/video',
        expect.objectContaining({ [`${kind}UploadId`]: 'first' }),
      );
    },
  );

  it('names both files when both fail', async () => {
    await startUpload('image');
    await respond(500, null);
    await startUpload('audio');
    await respond(500, null);

    expect(page.get('[data-testid="video-note"]').text()).toBe(
      'Could not attach your image and audio.',
    );
  });

  it('drops the failure once a retry works or the user generates without the file', async () => {
    await startUpload('image');
    await respond(500, null);
    await startUpload('image');
    await respond(200, { uploadId: 'up-2' });
    expect(page.text()).not.toContain('Could not attach');

    await startUpload('audio');
    await respond(500, null);
    expect(page.text()).toContain('Could not attach your audio.');
    await pressEveryGenerate();
    expect(page.text()).not.toContain('Could not attach');
  });

  it('is allowed again when a model without audio removes the upload', async () => {
    await startUpload('audio');
    await expectBlocked();

    page.getComponent(MediaModelPicker).vm.$emit('choose', { modelKey: 'WAN_3', length: 5 });
    await flushPromises();
    await respond(200, { uploadId: 'late', durationSec: 5 });

    await expectAllowed();
    expect(submit.mock.lastCall![1]).not.toHaveProperty('audioUploadId');
  });

  it('waits for a file sent here from another studio', async () => {
    page.unmount();
    routeQuery.asset = 'asset-1';
    mountPage();
    await page.get('[data-testid="video-prompt"]').setValue('a red kite');
    await expectBlocked();

    await respond(404, null);

    await expectAllowed();
  });
});
