import type { SpeechModelKey } from '@visual-ai/shared';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import VoiceStrip from '@/components/Speech/VoiceStrip.vue';

import { installMatchMedia } from '@/test/matchMediaMock';
import { installVoicePreviewMocks } from '@/test/voicePreviewMocks';

let preview: ReturnType<typeof installVoicePreviewMocks>;
let media: ReturnType<typeof installMatchMedia>;
let resizeCallbacks: ResizeObserverCallback[];

class FakeResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    resizeCallbacks.push(callback);
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  setActivePinia(createPinia());
  preview = installVoicePreviewMocks();
  media = installMatchMedia();
  resizeCallbacks = [];
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});

enableAutoUnmount(afterEach);

afterEach(() => {
  media.restore();
  preview.restore();
});

/** A parent that owns both values, as the composer does. */
function mountStrip(initialModel: SpeechModelKey = 'INWORLD_TTS_2', initialVoice = 'Ashley') {
  const modelKey = ref<SpeechModelKey>(initialModel);
  const voice = ref(initialVoice);
  const wrapper = mount(
    defineComponent(
      () => () =>
        h(VoiceStrip, {
          modelKey: modelKey.value,
          modelValue: voice.value,
          'onUpdate:modelValue': (next: string) => (voice.value = next),
        }),
    ),
  );
  return { wrapper, modelKey, voice };
}

type Strip = ReturnType<typeof mountStrip>['wrapper'];

const byTestId = (strip: Strip, id: string) => strip.find(`[data-testid="${id}"]`);
const voiceIds = (strip: Strip) =>
  strip.findAll('[data-testid="voice-option"]').map((card) => card.attributes('data-voice'));
const radioOf = (strip: Strip, id: string) => strip.get(`input[value="${id}"]`);

function rect(left: number, width: number) {
  return () => ({ left, width, right: left + width }) as DOMRect;
}

/** happy-dom has no layout: give the row a width, its content a width and the cast card a place. */
function layOut(strip: Strip, { content = 900, cardLeft = 400, castVoice = 'Ashley' } = {}) {
  const list = byTestId(strip, 'voice-list').element as HTMLElement;
  const scrollTo = vi.fn();
  Object.defineProperties(list, {
    scrollWidth: { configurable: true, value: content },
    clientWidth: { configurable: true, value: 300 },
    scrollLeft: { configurable: true, value: 10 },
    scrollTo: { configurable: true, value: scrollTo },
    getBoundingClientRect: { configurable: true, value: rect(0, 300) },
  });
  const card = radioOf(strip, castVoice).element.closest('li') as HTMLElement;
  card.getBoundingClientRect = rect(cardLeft, 150);
  return scrollTo;
}

async function resize() {
  for (const callback of resizeCallbacks) callback([], {} as ResizeObserver);
  await flushPromises();
}

describe('VoiceStrip', () => {
  it('renders every stock voice of the model, auditions disabled with no clips', () => {
    const { wrapper } = mountStrip();
    expect(wrapper.get('h3').text()).toBe('Cast a voice');
    expect(voiceIds(wrapper)).toEqual(['Ashley', 'Dennis', 'Alex', 'Darlene']);
    const auditions = wrapper.findAll('[data-testid="voice-audition"]');
    expect(auditions).toHaveLength(4);
    expect(auditions.map((button) => button.attributes('disabled'))).toEqual(['', '', '', '']);
  });

  it('puts its cards in one radio group that other strips do not share', () => {
    const groupOf = (strip: Strip) =>
      new Set(strip.findAll('input[type="radio"]').map((input) => input.attributes('name')));
    const pair = mount(
      defineComponent(
        () => () =>
          ['a', 'b'].map((key) =>
            h(VoiceStrip, { key, modelKey: 'INWORLD_TTS_2', modelValue: 'Ashley' }),
          ),
      ),
    );
    const [first, second] = pair.findAllComponents(VoiceStrip);
    expect(groupOf(first as unknown as Strip).size).toBe(1);
    expect(groupOf(second as unknown as Strip).size).toBe(1);
    expect(groupOf(pair as unknown as Strip).size).toBe(2);
  });

  it('renders nothing and keeps the voice for a model without stock voices', () => {
    const { wrapper, voice } = mountStrip('FLUX_QUICK' as SpeechModelKey, 'Ashley');
    expect(byTestId(wrapper, 'voice-strip').exists()).toBe(false);
    expect(voice.value).toBe('Ashley');
  });

  it.each([
    ['INWORLD_TTS_2', 'Dennis', 'Dennis, calm · male · US'],
    ['MINIMAX_SPEECH_28_HD', 'English_Wiselady', 'English Wiselady'],
  ] as const)('summarises the cast voice on %s', (model, cast, summary) => {
    const { wrapper } = mountStrip(model, cast);
    expect(byTestId(wrapper, 'voice-summary').text()).toBe(summary);
    expect(byTestId(wrapper, 'voice-notice').text()).toBe('');
  });

  it('casts the picked voice and updates the summary', async () => {
    const { wrapper, voice } = mountStrip();
    await radioOf(wrapper, 'Alex').setValue();
    expect(voice.value).toBe('Alex');
    expect(byTestId(wrapper, 'voice-summary').text()).toBe('Alex, bright · male · US');
  });

  it('keeps the voice when the new model offers it', async () => {
    const { wrapper, modelKey, voice } = mountStrip('INWORLD_TTS_2', 'Dennis');
    modelKey.value = 'INWORLD_TTS_15_MAX';
    await flushPromises();
    expect(voice.value).toBe('Dennis');
    expect(byTestId(wrapper, 'voice-notice').text()).toBe('');
  });

  it.each([
    ['CHATTERBOX_TURBO', 'Andy', 'Voice changed to Andy', 20],
    ['MINIMAX_SPEECH_28_HD', 'English_Wiselady', 'Voice changed to English Wiselady', 1],
  ] as const)(
    'falls back to the default voice of %s and says so',
    async (model, fallback, notice, count) => {
      const { wrapper, modelKey, voice } = mountStrip();
      modelKey.value = model;
      await flushPromises();
      expect(voice.value).toBe(fallback);
      expect(byTestId(wrapper, 'voice-notice').text()).toBe(notice);
      expect(byTestId(wrapper, 'voice-summary').exists()).toBe(false);
      expect(voiceIds(wrapper)).toHaveLength(count);
    },
  );

  it('replaces an invalid starting voice with the default', async () => {
    const { wrapper, voice } = mountStrip('INWORLD_TTS_2', 'Nobody');
    await flushPromises();
    expect(voice.value).toBe('Ashley');
    expect(byTestId(wrapper, 'voice-notice').text()).toBe('Voice changed to Ashley');
  });

  it('clears the fallback notice once a voice is picked', async () => {
    const { wrapper } = mountStrip('INWORLD_TTS_2', 'Nobody');
    await flushPromises();
    await radioOf(wrapper, 'Dennis').setValue();
    expect(byTestId(wrapper, 'voice-notice').text()).toBe('');
    expect(byTestId(wrapper, 'voice-summary').text()).toBe('Dennis, calm · male · US');
  });

  it('clears the fallback notice for good when the voice changes outside the strip', async () => {
    const { wrapper, voice } = mountStrip('INWORLD_TTS_2', 'Nobody');
    await flushPromises();

    voice.value = 'Dennis';
    await flushPromises();
    expect(byTestId(wrapper, 'voice-notice').text()).toBe('');
    expect(byTestId(wrapper, 'voice-summary').text()).toBe('Dennis, calm · male · US');

    voice.value = 'Ashley';
    await flushPromises();
    expect(byTestId(wrapper, 'voice-notice').text()).toBe('');
    expect(byTestId(wrapper, 'voice-summary').text()).toBe('Ashley, warm · female · US');
  });

  it('keeps the fallback notice when the model and an unavailable voice change together', async () => {
    const { wrapper, modelKey, voice } = mountStrip('INWORLD_TTS_2', 'Dennis');
    modelKey.value = 'CHATTERBOX_TURBO';
    voice.value = 'Alex';
    await flushPromises();
    expect(voice.value).toBe('Andy');
    expect(byTestId(wrapper, 'voice-notice').text()).toBe('Voice changed to Andy');
  });

  it('offers "All voices" only when the row overflows', async () => {
    const { wrapper } = mountStrip();
    layOut(wrapper, { content: 301 });
    await resize();
    expect(byTestId(wrapper, 'voice-toggle').exists()).toBe(false);

    layOut(wrapper, { content: 302 });
    await resize();
    expect(byTestId(wrapper, 'voice-toggle').text()).toBe('All voices');
  });

  it('spreads into a grid and gathers back, fading only after a toggle', async () => {
    const { wrapper } = mountStrip();
    layOut(wrapper);
    await resize();
    const list = byTestId(wrapper, 'voice-list');
    const toggle = byTestId(wrapper, 'voice-toggle');
    expect(list.classes()).toContain('voices--row');
    expect(list.classes()).not.toContain('voices--gather');
    expect(toggle.attributes('aria-expanded')).toBe('false');
    expect(toggle.attributes('aria-controls')).toBe(list.attributes('id'));

    await toggle.trigger('click');
    await resize();
    expect(list.classes()).toEqual(expect.arrayContaining(['voices--grid', 'voices--spread']));
    expect(toggle.text()).toBe('Show fewer');
    expect(toggle.attributes('aria-expanded')).toBe('true');

    await toggle.trigger('click');
    await flushPromises();
    expect(list.classes()).toEqual(expect.arrayContaining(['voices--row', 'voices--gather']));
    expect(toggle.text()).toBe('All voices');
  });

  it('collapses when the model changes', async () => {
    const { wrapper, modelKey } = mountStrip();
    layOut(wrapper);
    await resize();
    await byTestId(wrapper, 'voice-toggle').trigger('click');

    modelKey.value = 'CHATTERBOX_TURBO';
    await flushPromises();

    const list = byTestId(wrapper, 'voice-list');
    expect(list.classes()).toContain('voices--row');
    expect(list.classes()).not.toContain('voices--gather');
  });

  // 400 (card) - 0 (row) - (300 - 150) / 2 = 325, added to the current offset of 10.
  it.each([
    [false, 'smooth'],
    [true, 'instant'],
  ])('centres an off-screen cast card (reduced motion %s: %s)', async (reduced, behavior) => {
    media.setReducedMotion(reduced);
    const { wrapper, voice } = mountStrip();
    const scrollTo = layOut(wrapper, { castVoice: 'Darlene' });
    voice.value = 'Darlene';
    await flushPromises();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 335, behavior });
  });

  it('scrolls to a card cut off at the left edge', async () => {
    const { wrapper, voice } = mountStrip();
    const scrollTo = layOut(wrapper, { cardLeft: -50, castVoice: 'Dennis' });
    voice.value = 'Dennis';
    await flushPromises();
    // -50 - 0 - 75 = -125, added to the current offset of 10.
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: -115, behavior: 'smooth' });
  });

  it('does not scroll when the cast card is already fully in view', async () => {
    const { wrapper, voice } = mountStrip();
    const scrollTo = layOut(wrapper, { cardLeft: 150, castVoice: 'Dennis' });
    voice.value = 'Dennis';
    await flushPromises();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not scroll the expanded grid, and reveals the cast card on collapse', async () => {
    const { wrapper, voice } = mountStrip();
    const scrollTo = layOut(wrapper, { castVoice: 'Darlene' });
    await resize();
    await byTestId(wrapper, 'voice-toggle').trigger('click');
    voice.value = 'Darlene';
    await flushPromises();
    expect(scrollTo).not.toHaveBeenCalled();

    await byTestId(wrapper, 'voice-toggle').trigger('click');
    await flushPromises();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 335, behavior: 'instant' });
  });

  it('does not scroll when the voice matches no card', async () => {
    const { wrapper, voice } = mountStrip();
    const scrollTo = layOut(wrapper);
    voice.value = 'Nobody';
    await flushPromises();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
