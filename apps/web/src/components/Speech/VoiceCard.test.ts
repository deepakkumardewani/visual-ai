import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import VoiceCard from '@/components/Speech/VoiceCard.vue';

import { usePlayerStore } from '@/stores/player';

import { installVoicePreviewMocks } from '@/test/voicePreviewMocks';

const ASHLEY_CLIP = '/voice-samples/inworld/Ashley.mp3';

let preview: ReturnType<typeof installVoicePreviewMocks>;

beforeEach(() => {
  setActivePinia(createPinia());
  preview = installVoicePreviewMocks();
});

enableAutoUnmount(afterEach);

afterEach(() => {
  preview.restore();
  vi.restoreAllMocks();
});

function mountCard(props: Record<string, unknown> = {}) {
  return mount(VoiceCard, {
    props: {
      catalog: 'inworld' as const,
      voiceId: 'Ashley',
      name: 'Ashley',
      modelName: 'Inworld TTS 2.0',
      group: 'voices',
      modelValue: 'Dennis',
      ...props,
    },
  });
}

type Card = ReturnType<typeof mountCard>;

const radio = (card: Card) => card.get('input[type="radio"]');
const audition = (card: Card) => card.get('[data-testid="voice-audition"]');

describe('VoiceCard', () => {
  it('names the radio with the voice and its traits', () => {
    const card = mountCard();
    expect(radio(card).attributes('aria-label')).toBe('Ashley, warm · female · US');
    expect(card.get('[data-testid="voice-traits"]').text()).toBe('warm · female · US');
  });

  it('shows no traits line for a voice without approved traits', () => {
    const card = mountCard({ catalog: 'chatterbox', voiceId: 'Aaron', name: 'Aaron' });
    expect(radio(card).attributes('aria-label')).toBe('Aaron');
    expect(card.find('[data-testid="voice-traits"]').exists()).toBe(false);
  });

  it('casts the raw voice id, not the display name', async () => {
    const card = mountCard({
      catalog: 'minimax',
      voiceId: 'English_Wiselady',
      name: 'English Wiselady',
    });
    await radio(card).setValue();
    expect(card.emitted('update:modelValue')).toEqual([['English_Wiselady']]);
  });

  it.each([
    ['Ashley', true, 'tw-opacity-100'],
    ['Dennis', false, 'tw-opacity-0'],
  ])('with %s cast, marks the card by outline and label: %s', (cast, checked, opacity) => {
    const card = mountCard({ modelValue: cast });
    expect((radio(card).element as HTMLInputElement).checked).toBe(checked);
    expect(card.get('[data-testid="voice-outline"]').classes()).toContain(opacity);
    expect(card.get('[data-testid="voice-cast"]').classes()).toContain(opacity);
    expect(card.get('[data-testid="voice-cast"]').text()).toBe('Cast');
  });

  it('disables the audition and explains why when the voice has no clip', () => {
    const card = mountCard();
    expect(audition(card).attributes()).toMatchObject({
      disabled: '',
      'aria-label': 'Preview not available for Ashley',
      title: 'Preview not available',
    });
    const hintId = radio(card).attributes('aria-describedby');
    expect(card.get(`[id="${hintId}"]`).text()).toBe('Preview not available');
  });

  it('hides the visible hint under the Cast label once the clipless voice is cast', () => {
    const card = mountCard({ modelValue: 'Ashley' });
    const hintId = radio(card).attributes('aria-describedby');
    expect(card.get(`[id="${hintId}"]`).classes()).toContain('tw-opacity-0');
  });

  it('plays the static clip in the player without casting or calling any endpoint', async () => {
    preview.addClip('inworld:Ashley', ASHLEY_CLIP);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const card = mountCard();
    expect(audition(card).attributes('aria-label')).toBe('Preview Ashley');
    expect(radio(card).attributes('aria-describedby')).toBeUndefined();
    expect(audition(card).attributes('title')).toBeUndefined();

    await audition(card).trigger('click');
    await flushPromises();

    expect(usePlayerStore().track).toMatchObject({
      id: 'voice-sample:inworld:Ashley',
      src: ASHLEY_CLIP,
      title: 'Ashley',
      artist: 'Voice preview · Inworld TTS 2.0',
    });
    expect(card.emitted('update:modelValue')).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows the equaliser while playing and pauses on the second press', async () => {
    preview.addClip('inworld:Ashley', ASHLEY_CLIP);
    const card = mountCard();
    expect(card.find('[data-testid="voice-eq"]').exists()).toBe(false);

    await audition(card).trigger('click');
    await flushPromises();
    expect(card.find('[data-testid="voice-eq"]').exists()).toBe(true);
    expect(audition(card).attributes('aria-label')).toBe('Pause preview of Ashley');

    await audition(card).trigger('click');
    expect(usePlayerStore().status).toBe('paused');
    expect(card.find('[data-testid="voice-eq"]').exists()).toBe(false);
    expect(audition(card).attributes('aria-label')).toBe('Preview Ashley');
  });
});
