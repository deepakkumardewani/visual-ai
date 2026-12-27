/** The price the model picker quotes must be the price Generate shows once that model is chosen. */
import {
  FeatureType,
  getVideoModelOptions,
  VIDEO_STUDIO_MODEL_KEYS,
  type VideoStudioModelKey,
} from '@visual-ai/shared';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, reactive, ref, type Component } from 'vue';

const { draft } = vi.hoisted(() => ({ draft: { value: {} as Record<string, unknown> } }));

vi.mock('@/composables/useFetch', () => ({ useFetch: vi.fn() }));
vi.mock('@/composables/usePageSeo', () => ({ usePageSeo: vi.fn() }));
vi.mock('@/composables/useMediaDraft', () => ({ useMediaDraft: () => ({ draft: draft.value }) }));
vi.mock('@/composables/useMediaJob', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/composables/useMediaJob')>()),
  useMediaJob: () => ({
    state: ref({ phase: 'idle' }),
    isBusy: computed(() => false),
    submit: vi.fn(),
    retry: vi.fn(),
    reset: vi.fn(),
  }),
}));
vi.mock('@/composables/useStudioLibrary', () => ({
  useStudioLibrary: () => ({ hasFailed: ref(false), count: ref(1), isLoaded: ref(true) }),
}));
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import ConvertTagsDialog from '@/components/Speech/ConvertTagsDialog.vue';
import MediaModelPicker from '@/components/Studio/MediaModelPicker.vue';
import VideoComposer from '@/components/Video/VideoComposer.vue';

import { useFetch } from '@/composables/useFetch';
import MusicPage from '@/pages/Music.vue';
import SongPage from '@/pages/SongStudio.vue';
import SpeechPage from '@/pages/Speech.vue';
import VideoPage from '@/pages/Video.vue';

/** 7 has no preset, so the picker shows it as Auto. */
const LENGTHS_SEC = [5, 7, 20];
/** Billed as 13 s: audio sets the length of a P-Video run, whatever the slider says. */
const AUDIO_SEC = 12.4;
const SLOW_TEST_MS = 60_000;

let page: VueWrapper;

const $ = (selector: string) => document.body.querySelector<HTMLElement>(selector);
const creditsIn = (text: string | null | undefined) =>
  Number(/(\d+) credits?/.exec(text ?? '')?.[1]);
const quoted = () =>
  creditsIn(
    $('[data-testid="media-model-cost"] [aria-label$="credits"]')?.getAttribute('aria-label'),
  );
const badge = (key: string) =>
  creditsIn($(`[data-model-key="${key}"] [aria-label$="credits"]`)?.getAttribute('aria-label'));
const charged = () =>
  page
    .findAll('[data-testid="studio-generate"] [aria-label$="credits"]')
    .map((cost) => creditsIn(cost.attributes('aria-label')));
const lengthOptions = () =>
  Array.from(
    document.body.querySelectorAll<HTMLElement>(
      '[data-testid="media-model-details"] [role="radio"]',
    ),
  );

function mountPage(component: Component) {
  page = mount(component, {
    attachTo: document.body,
    global: {
      stubs: {
        StudioFrame: { template: '<div><slot name="composer" /><slot name="mobile-bar" /></div>' },
        BuyMoreCreditsDialog: true,
        LowCreditsDialog: true,
        ConfirmChainActionDialog: true,
        ConvertTagsDialog: true,
        transition: true,
      },
    },
  });
}

async function openPicker() {
  page.getComponent(MediaModelPicker).vm.$emit('update:open', true);
  await flushPromises();
}

async function click(element: HTMLElement | null) {
  element!.click();
  await flushPromises();
}

const pickerKeys = () => page.getComponent(MediaModelPicker).props('models') as readonly string[];

beforeEach(() => {
  setActivePinia(createPinia());
  draft.value = reactive({
    prompt: 'a red kite',
    lyrics: 'la la la la la la la la la la',
    text: '',
    durationSec: null,
  });
  URL.createObjectURL = vi.fn(() => 'blob:beat');
  URL.revokeObjectURL = vi.fn();
  vi.mocked(useFetch).mockReturnValue({
    json: async () => ({
      data: ref({ uploadId: 'up-1', durationSec: AUDIO_SEC }),
      statusCode: ref(200),
    }),
  } as unknown as ReturnType<typeof useFetch>);
});
afterEach(() => page.unmount());

interface VideoStart {
  modelKey: VideoStudioModelKey;
  resolution: string;
  durationSec: number;
  useDraft: boolean;
  hasAudio: boolean;
}

async function compose(start: VideoStart) {
  page.getComponent(MediaModelPicker).vm.$emit('choose', {
    modelKey: start.modelKey,
    length: start.durationSec,
  });
  await flushPromises();
  const { vm } = page.getComponent(VideoComposer);
  vm.$emit('update:resolution', start.resolution);
  vm.$emit('update:useDraft', start.useDraft);
  const isAttached = page.getComponent(VideoComposer).props('audioUpload').uploaded.value !== null;
  if (start.hasAudio && !isAttached) {
    const input = page.get('[data-testid="video-audio-input"]');
    const file = new File([new Uint8Array(4)], 'beat.mp3', { type: 'audio/mpeg' });
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
  }
  await flushPromises();
}

const VIDEO_STARTS = VIDEO_STUDIO_MODEL_KEYS.flatMap((modelKey) => {
  const { resolutions, supportsAudio } = getVideoModelOptions(modelKey)!;
  const audioCases = supportsAudio ? [false, true] : [false];
  return resolutions.flatMap((resolution) =>
    audioCases.map((hasAudio) => ({ modelKey, resolution, hasAudio })),
  );
});

describe(`${FeatureType.VIDEO} picker price`, () => {
  it.each(VIDEO_STARTS)(
    'equals Generate from $modelKey at $resolution, audio: $hasAudio',
    async (base) => {
      mountPage(VideoPage);
      const { min, max } = getVideoModelOptions(base.modelKey)!.durationSec;
      const mismatches: string[] = [];
      for (const requested of LENGTHS_SEC) {
        for (const useDraft of [true, false]) {
          const durationSec = Math.min(max, Math.max(min, requested));
          for (const key of VIDEO_STUDIO_MODEL_KEYS) {
            let optionCount = 1;
            for (let index = 0; index < optionCount; index += 1) {
              await compose({ ...base, durationSec, useDraft });
              await openPicker();
              await click($(`[data-model-key="${key}"]`));
              const options = lengthOptions();
              optionCount = options.length;
              await click(options[index]);
              const quote = [quoted(), badge(key)];
              const label = options[index].textContent?.trim();
              await click($('[data-testid="media-model-use"]'));
              const prices = [...quote, ...charged()];
              if (prices.length !== 4 || new Set(prices).size !== 1) {
                mismatches.push(`${durationSec}s draft=${useDraft} -> ${key} ${label}: ${prices}`);
              }
            }
          }
        }
      }
      expect(mismatches).toEqual([]);
    },
    SLOW_TEST_MS,
  );

  it('names the seconds it priced, Auto included', async () => {
    mountPage(VideoPage);
    const start = { modelKey: 'P_VIDEO', resolution: '720p', useDraft: false } as const;

    await compose({ ...start, durationSec: 7, hasAudio: false });
    await openPicker();
    expect($('[data-testid="media-model-cost"]')!.textContent).toContain(
      '28 credits for Auto (0:07)',
    );

    await click($('[data-testid="media-model-use"]'));
    await compose({ ...start, durationSec: 5, hasAudio: true });
    await openPicker();
    expect($('[data-testid="media-model-cost"]')!.textContent).toContain('52 credits for 0:13');
  });
});

describe('audio studios picker price', () => {
  it.each([
    { studio: 'Music', component: MusicPage },
    { studio: 'Song', component: SongPage },
  ])('$studio equals Generate for every model', async ({ component }) => {
    mountPage(component);
    for (const key of pickerKeys()) {
      await openPicker();
      const row = $(`[data-model-key="${key}"]`);
      await click(row);
      if (row!.getAttribute('aria-disabled') === 'true') continue;
      const quote = quoted();
      expect(badge(key)).toBe(quote);
      await click($('[data-testid="media-model-use"]'));
      expect(new Set(charged())).toEqual(new Set([quote]));
    }
  });

  it('Speech equals Generate for every model, cues the model drops included', async () => {
    const script = `${'[laughing] [whispering] [angry] '.repeat(40)}Hello there.`;
    draft.value.text = script;
    mountPage(SpeechPage);
    const keys = pickerKeys();
    page.unmount();

    for (const key of keys) {
      draft.value = reactive({ prompt: '', lyrics: '', text: script, durationSec: null });
      mountPage(SpeechPage);
      await openPicker();
      await click($(`[data-model-key="${key}"]`));
      const quote = quoted();
      expect(badge(key)).toBe(quote);
      await click($('[data-testid="media-model-use"]'));
      const convert = page.findComponent(ConvertTagsDialog);
      if (convert.exists()) convert.vm.$emit('convert');
      await flushPromises();
      expect(new Set(charged()), key).toEqual(new Set([quote]));
      page.unmount();
    }
    mountPage(SpeechPage);
  });
});
