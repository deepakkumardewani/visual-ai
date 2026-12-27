import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const costOverride = vi.hoisted(() => ({ fail: false }));

vi.mock('@visual-ai/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@visual-ai/shared')>();
  return {
    ...actual,
    getMediaCreditCost: (...args: Parameters<typeof actual.getMediaCreditCost>) => {
      if (costOverride.fail) throw new Error('no price');
      return actual.getMediaCreditCost(...args);
    },
  };
});

import { MODEL_IDS, TTS_VOICES, type MediaCostInput, type MediaModelKey } from '@visual-ai/shared';

import MediaModelDetails from '@/components/Studio/MediaModelDetails.vue';
import {
  AUTO_LENGTH,
  type LengthChoice,
  adjustableLength,
  draftNotes,
  headlineLimit,
  kindTag,
  lengthOptions,
  lockedSetting,
  quoteModel,
  resolvedLength,
  specRows,
} from '@/components/Studio/mediaModelOptions';

import type { Model } from '@/types/model';

import { MEDIA_MODELS } from '@/utils/models';

const modelFor = (key: MediaModelKey): Model =>
  MEDIA_MODELS.find((entry) => entry.id === MODEL_IDS[key])!;

function mountDetails(key: MediaModelKey, props: Record<string, unknown> = {}) {
  return mount(MediaModelDetails, {
    props: {
      model: modelFor(key),
      modelKey: key,
      current: false,
      draft: {},
      quote: { credits: 40, seconds: 30 },
      length: AUTO_LENGTH,
      ...props,
    },
  });
}

beforeEach(() => {
  costOverride.fail = false;
});

describe('adjustableLength', () => {
  it('returns the range only for models whose length is a user input', () => {
    expect(adjustableLength('STABLE_AUDIO_25')).toEqual({ min: 1, max: 190, default: 30 });
    expect(adjustableLength('WAN_3')).toEqual({ min: 2, max: 30, default: 5 });
  });

  it('returns null for fixed-length and length-less models', () => {
    expect(adjustableLength('LYRIA_2')).toBeNull();
    expect(adjustableLength('INWORLD_TTS_2')).toBeNull();
  });
});

describe('lengthOptions', () => {
  it('lists Auto, the last three presets in range, then the maximum', () => {
    expect(lengthOptions('STABLE_AUDIO_25').map((o) => o.label)).toEqual([
      'Auto',
      '0:30',
      '1:00',
      '2:00',
      '3:10',
    ]);
    expect(lengthOptions('P_VIDEO')).toEqual([
      { label: 'Auto', value: 'auto' },
      { label: '0:05', value: 5 },
      { label: '0:10', value: 10 },
      { label: '0:15', value: 15 },
      { label: '0:20', value: 20 },
    ]);
  });

  it('is empty when length is not adjustable', () => {
    expect(lengthOptions('LYRIA_2')).toEqual([]);
    expect(lengthOptions('MINIMAX_MUSIC_26')).toEqual([]);
  });
});

describe('resolvedLength', () => {
  it('maps Auto to the model default', () => {
    expect(resolvedLength('STABLE_AUDIO_25', AUTO_LENGTH)).toBe(30);
  });

  it('clamps a choice into the model range', () => {
    expect(resolvedLength('STABLE_AUDIO_25', 500)).toBe(190);
    expect(resolvedLength('STABLE_AUDIO_25', 0)).toBe(1);
    expect(resolvedLength('STABLE_AUDIO_25', 60)).toBe(60);
  });

  it('is undefined for models with no duration', () => {
    expect(resolvedLength('IMAGE_WATERMARK', AUTO_LENGTH)).toBeUndefined();
  });
});

describe('quoteModel', () => {
  const quote = (key: MediaModelKey, input: MediaCostInput, length: LengthChoice = AUTO_LENGTH) =>
    quoteModel(key, length, () => input);

  it('prices the input the studio builds, with the seconds it covers', () => {
    expect(quote('WAN_3', { kind: 'seconds', durationSec: 7, resolution: '720p' })).toEqual({
      credits: 98,
      seconds: 7,
    });
  });

  it('names the run length for models with a flat price', () => {
    expect(quote('STABLE_AUDIO_25', { kind: 'file' }, 60)).toEqual({ credits: 40, seconds: 60 });
    expect(quote('STABLE_AUDIO_25', { kind: 'file' })).toEqual({ credits: 40, seconds: 30 });
  });

  it('has no seconds for models without a length', () => {
    expect(quote('INWORLD_TTS_2', { kind: 'chars', chars: 2000 })).toEqual({ credits: 10 });
  });

  it('passes the model and picked length to the studio', () => {
    const costInput = vi.fn((): MediaCostInput => ({ kind: 'file' }));
    quoteModel('LYRIA_2', 10, costInput);
    expect(costInput).toHaveBeenCalledWith('LYRIA_2', 10);
  });

  it('has null credits instead of throwing when the price cannot be computed', () => {
    costOverride.fail = true;
    expect(quote('LYRIA_2', { kind: 'file' }).credits).toBeNull();
  });
});

describe('headlineLimit', () => {
  it('prefers the length, then lyrics, then the script limit', () => {
    expect(headlineLimit('STABLE_AUDIO_25')).toBe('Up to 3:10');
    expect(headlineLimit('MINIMAX_MUSIC_26')).toBe('Up to 3,500 lyric chars');
    expect(headlineLimit('MINIMAX_SPEECH_28_HD')).toBe('Up to 10,000 chars');
  });

  it('is null when the model has no headline limit', () => {
    expect(headlineLimit('IMAGE_WATERMARK')).toBeNull();
  });
});

describe('specRows', () => {
  it('reads length and prompt limits from the registry', () => {
    expect(specRows('STABLE_AUDIO_25')).toEqual([
      { term: 'Length', value: '1 second to 3:10, or Auto' },
      { term: 'Prompt', value: 'Up to 2,000 characters' },
    ]);
    expect(specRows('WAN_3')[0]).toEqual({ term: 'Length', value: '2 seconds to 0:30, or Auto' });
  });

  it('describes a fixed length as per clip', () => {
    expect(specRows('LYRIA_2')[0]).toEqual({ term: 'Length', value: '0:30 per clip' });
  });

  it('adds Lyrics and Script rows where the model has them', () => {
    expect(specRows('MINIMAX_MUSIC_15')).toContainEqual({
      term: 'Lyrics',
      value: 'Up to 600 characters',
    });
    expect(specRows('CHATTERBOX_TURBO')).toEqual([
      { term: 'Script', value: 'Up to 500 characters' },
      { term: 'Price', value: expect.stringMatching(/^\d+ credits per 1,000 characters$/) },
    ]);
  });

  it('is empty for tools with no limits', () => {
    expect(specRows('IMAGE_WATERMARK')).toEqual([]);
  });

  // The registry names Minimax Music's prompt input `stylePrompt`; it must still count as a prompt.
  it('lists the style prompt of Minimax Music 1.5', () => {
    expect(specRows('MINIMAX_MUSIC_15')).toContainEqual({
      term: 'Prompt',
      value: 'Up to 300 characters',
    });
  });
});

describe('draftNotes', () => {
  it('marks supported fields as carrying over', () => {
    expect(draftNotes('STABLE_AUDIO_25', { promptChars: 100 })).toEqual([
      { field: 'Prompt', tone: 'carry', text: 'Prompt, 100 characters, carries over' },
    ]);
  });

  it('marks unsupported fields as not used by the model', () => {
    const notes = draftNotes('STABLE_AUDIO_25', { lyricsChars: 10, textChars: 5 });

    expect(notes.map((n) => [n.field, n.tone, n.text])).toEqual([
      ['Lyrics', 'unused', 'Lyrics not used by Stable Audio 2.5'],
      ['Script', 'unused', 'Script not used by Stable Audio 2.5'],
    ]);
  });

  it('flags over-limit fields without truncating them', () => {
    expect(draftNotes('STABLE_AUDIO_25', { durationSec: 200 })).toEqual([
      {
        field: 'Length',
        tone: 'over',
        text: 'Length is 3:20, over the 3:10 limit. Kept as written.',
      },
    ]);
  });

  it('ignores empty, zero and Auto fields', () => {
    expect(draftNotes('STABLE_AUDIO_25', { promptChars: 0, durationSec: null })).toEqual([]);
    expect(draftNotes('STABLE_AUDIO_25', {})).toEqual([]);
  });
});

describe('lockedSetting', () => {
  it('shows the fixed length for fixed-length models', () => {
    expect(lockedSetting('LYRIA_2', { title: 'Lyria 2' })).toEqual({
      label: 'Length',
      value: '0:30',
      hint: 'Fixed by Lyria 2',
    });
  });

  it('shows the studio badge for unavailable models', () => {
    expect(
      lockedSetting('STABLE_AUDIO_25', {
        title: 'Stable Audio 2.5',
        unavailable: { reason: 'Use Song', badge: 'Song' },
      }),
    ).toEqual({ label: 'Settings', value: 'Song studio', hint: 'Not adjustable here' });
  });

  it('is null for adjustable-length and length-less models', () => {
    expect(lockedSetting('STABLE_AUDIO_25', { title: 'x' })).toBeNull();
    expect(lockedSetting('INWORLD_TTS_2', { title: 'x' })).toBeNull();
    expect(lockedSetting('MINIMAX_MUSIC_26', { title: 'x' })).toBeNull();
  });

  it('says the model sets the length when the studio tracks one', () => {
    expect(
      lockedSetting('MINIMAX_MUSIC_26', { title: 'Minimax Music 2.6', tracksLength: true }),
    ).toEqual({ label: 'Length', value: 'Auto', hint: 'Set by Minimax Music 2.6' });
  });
});

describe('kindTag', () => {
  it('names what each kind of model produces', () => {
    expect(kindTag('LYRIA_2')).toBe('Instrumental only');
    expect(kindTag('MINIMAX_MUSIC_26')).toBe('Vocals and lyrics');
    expect(kindTag('INWORLD_TTS_2')).toBe('Speech');
    expect(kindTag('P_VIDEO')).toBe('Video');
    expect(kindTag('IMAGE_WATERMARK')).toBe('Tool');
  });
});

describe('MediaModelDetails', () => {
  it('shows the model, provider, highlights, spec rows and cost for Auto length', () => {
    const wrapper = mountDetails('STABLE_AUDIO_25', { current: true });
    const text = wrapper.text();

    expect(wrapper.find('h2').text()).toBe('Stable Audio 2.5');
    expect(text).toContain('Stability AI');
    expect(wrapper.find('[aria-label="Highlights"]').text()).toContain('Selected');
    expect(wrapper.find('[aria-label="Highlights"]').text()).toContain('Instrumental only');
    expect(wrapper.find('[aria-label="Highlights"]').text()).toContain('Up to 3:10');
    expect(text).toContain('Up to 2,000 characters');
    expect(wrapper.get('[data-testid="media-model-cost"]').text()).toContain(
      '40 credits for Auto (0:30)',
    );
  });

  it('omits the Selected tag when the model is not current', () => {
    const wrapper = mountDetails('STABLE_AUDIO_25');

    expect(wrapper.find('[aria-label="Highlights"]').text()).not.toContain('Selected');
  });

  it('updates the length model and the cost when a length is picked', async () => {
    const wrapper = mountDetails('WAN_3', {
      quote: { credits: 70, seconds: 5 },
      'onUpdate:length': (value: LengthChoice) =>
        wrapper.setProps({ length: value, quote: { credits: 140, seconds: Number(value) } }),
    });
    const radios = wrapper.findAll('[role="radio"]');
    expect(radios.map((r) => r.text())).toEqual(['Auto', '0:05', '0:10', '0:15', '0:30']);

    await radios[2]!.trigger('click');

    expect(wrapper.emitted('update:length')?.at(-1)).toEqual([10]);
    expect(wrapper.get('[data-testid="media-model-cost"]').text()).toContain(
      '140 credits for 0:10',
    );
  });

  it('shows the locked frame instead of a control for fixed-length models', () => {
    const wrapper = mountDetails('LYRIA_2');

    expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="media-model-locked"]').text()).toContain('Fixed by Lyria 2');
  });

  it('lists the voices of the model on show, not of the chosen one', () => {
    setActivePinia(createPinia());
    const minimax = mountDetails('MINIMAX_SPEECH_28_HD', { draft: { textChars: 100 } });

    expect(minimax.findAll('[data-testid="voice-mini"]')).toHaveLength(TTS_VOICES.minimax.length);
    expect(minimax.find('[data-testid="voice-mini"] [role="radio"]').exists()).toBe(false);
  });

  it('lists only the cues the model on show can perform', () => {
    setActivePinia(createPinia());
    const cuesOf = (key: MediaModelKey) =>
      mountDetails(key, { draft: { textChars: 100 } })
        .get('[data-testid="media-model-cues"]')
        .text();

    expect(cuesOf('MINIMAX_SPEECH_28_HD')).toContain('Humming');
    expect(cuesOf('CHATTERBOX_TURBO')).not.toContain('Humming');
  });

  it('shows no voices for a model without a voice catalog', () => {
    const wrapper = mountDetails('MINIMAX_MUSIC_26');

    expect(wrapper.find('[data-testid="media-model-voices"]').exists()).toBe(false);
  });

  it('omits the settings section for models with no length at all', () => {
    setActivePinia(createPinia());
    const wrapper = mountDetails('INWORLD_TTS_2', {
      draft: { textChars: 20 },
      quote: { credits: 1 },
    });

    expect(wrapper.find('[data-testid="media-model-locked"]').exists()).toBe(false);
    expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="media-model-cost"]').text()).toContain(
      '1 credit for this script',
    );
  });

  it('explains why a model is unavailable and swaps the control for the studio frame', () => {
    const wrapper = mountDetails('MINIMAX_MUSIC_26', {
      unavailable: { reason: 'Songs are made in the Song studio.', badge: 'Song' },
    });

    expect(wrapper.get('[data-testid="media-model-unavailable"]').text()).toBe(
      'Songs are made in the Song studio.',
    );
    expect(wrapper.get('[data-testid="media-model-locked"]').text()).toContain('Song studio');
    expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false);
  });

  it('hides the length control for an unavailable adjustable model', () => {
    const wrapper = mountDetails('STABLE_AUDIO_25', {
      unavailable: { reason: 'Not here', badge: 'Music' },
    });

    expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="media-model-locked"]').text()).toContain('Music studio');
  });

  it('lists unused and over-limit draft notes but not carried ones', () => {
    const wrapper = mountDetails('STABLE_AUDIO_25', {
      draft: { promptChars: 50, lyricsChars: 10, durationSec: 200 },
    });
    const notes = wrapper.get('[data-testid="media-model-draft-notes"]').text();

    expect(notes).toContain('Lyrics not used by Stable Audio 2.5');
    expect(notes).toContain('over the 3:10 limit');
    expect(notes).not.toContain('carries over');
  });

  it('hides the draft notes when the host already lists them', () => {
    const wrapper = mountDetails('STABLE_AUDIO_25', {
      draft: { lyricsChars: 10 },
      showDraftNotes: false,
    });

    expect(wrapper.find('[data-testid="media-model-draft-notes"]').exists()).toBe(false);
  });

  it('shows no notes list when nothing is flagged', () => {
    const wrapper = mountDetails('STABLE_AUDIO_25', { draft: { promptChars: 50 } });

    expect(wrapper.find('[data-testid="media-model-draft-notes"]').exists()).toBe(false);
  });

  it('says the price is pending when it cannot be computed', () => {
    const wrapper = mountDetails('LYRIA_2', { quote: { credits: null } });

    expect(wrapper.get('[data-testid="media-model-cost"]').text()).toContain(
      'Priced when your input is ready',
    );
  });
});
