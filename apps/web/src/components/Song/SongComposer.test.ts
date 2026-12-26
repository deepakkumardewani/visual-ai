import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { SONG_LYRICS_LIMITS, SONG_PROMPT_LIMITS } from '@visual-ai/shared';
import { beforeEach, describe, expect, it } from 'vitest';

import SongComposer from '@/components/Song/SongComposer.vue';
import { SONG_STYLE_TAGS, songDisabledReason } from '@/components/Song/songPresets';

const VALID_PROMPT = 'warm indie folk';
const VALID_LYRICS = '[Verse]\nsome words here';

const mountComposer = (prompt = '', lyrics = '') => {
  const wrapper = mount(SongComposer, {
    global: { plugins: [createPinia()] },
    props: {
      prompt,
      lyrics,
      mode: 'write' as const,
      modelLabel: 'Minimax Music 2.6',
      provider: 'Minimax',
      cost: 6,
      'onUpdate:prompt': (value: string) => wrapper.setProps({ prompt: value }),
      'onUpdate:lyrics': (value: string) => wrapper.setProps({ lyrics: value }),
    },
  });
  return wrapper;
};

describe('songDisabledReason', () => {
  it('asks for a longer style when the prompt is too short', () => {
    expect(songDisabledReason('short', VALID_LYRICS)).toBe(
      `Describe the style in at least ${SONG_PROMPT_LIMITS.min} characters.`,
    );
  });

  it('checks the style before the lyrics', () => {
    expect(songDisabledReason('', '')).toContain('Describe the style');
  });

  it('asks for longer lyrics when only the lyrics are too short', () => {
    expect(songDisabledReason(VALID_PROMPT, 'la la')).toBe(
      `Write at least ${SONG_LYRICS_LIMITS.min} characters of lyrics.`,
    );
  });

  it('ignores surrounding whitespace when counting', () => {
    expect(songDisabledReason(`   ${'a'.repeat(9)}   `, VALID_LYRICS)).toContain('Describe');
    expect(songDisabledReason(VALID_PROMPT, `  ${'a'.repeat(9)}\n`)).toContain('Write at least');
  });

  it('explains the over-limit state and allows exactly the maximum', () => {
    const atMax = 'b'.repeat(SONG_LYRICS_LIMITS.max);
    expect(songDisabledReason(VALID_PROMPT, atMax)).toBe('');
    expect(songDisabledReason(VALID_PROMPT, `${atMax}b`)).toContain('over 3000');
  });

  it('returns an empty string at exactly the minimums', () => {
    expect(
      songDisabledReason('a'.repeat(SONG_PROMPT_LIMITS.min), 'b'.repeat(SONG_LYRICS_LIMITS.min)),
    ).toBe('');
  });
});

describe('SongComposer', () => {
  beforeEach(() => sessionStorage.clear());

  it('shows the style counter and marks it at the max length', async () => {
    const wrapper = mountComposer('12 chars....');
    const counter = wrapper.get('[data-testid="style-counter"]');
    expect(counter.text()).toBe(`12 / ${SONG_PROMPT_LIMITS.max}`);
    expect(counter.classes()).not.toContain('tw-text-error');
    await wrapper.setProps({ prompt: 'a'.repeat(SONG_PROMPT_LIMITS.max) });
    expect(counter.classes()).toContain('tw-text-error');
  });

  it('caps the style input at the prompt limit', () => {
    expect(mountComposer().get('[data-testid="style-input"]').attributes('maxlength')).toBe(
      String(SONG_PROMPT_LIMITS.max),
    );
  });

  it('emits typed style text through the prompt model', async () => {
    const wrapper = mountComposer();
    await wrapper.get('[data-testid="style-input"]').setValue('jazz');
    expect(wrapper.emitted('update:prompt')!.at(-1)).toEqual(['jazz']);
  });

  it('adds a style tag to what was typed and marks it pressed', async () => {
    const wrapper = mountComposer('warm tape');
    const tag = wrapper.findAll('[data-testid="styles-tag"]')[3]!;
    await tag.trigger('click');
    expect(wrapper.emitted('update:prompt')!.at(-1)).toEqual([
      `warm tape, ${SONG_STYLE_TAGS[3]!.name}`,
    ]);
    expect(tag.attributes('aria-pressed')).toBe('true');
  });

  it('blocks Generate with a spoken reason until the song can run', async () => {
    const wrapper = mountComposer();
    await wrapper.setProps({ disabledReason: 'Write some lyrics.' });
    const button = wrapper.get('[data-testid="studio-generate"]');
    const reason = wrapper.get(`[id="${button.attributes('aria-describedby')}"]`);
    expect(reason.text()).toBe('Write some lyrics.');
    await button.trigger('click');
    expect(wrapper.emitted('generate')).toBeUndefined();
    await wrapper.setProps({ disabledReason: '' });
    await button.trigger('click');
    expect(wrapper.emitted('generate')).toHaveLength(1);
  });

  it.each([
    ['style', { prompt: 'jazz' }],
    ['lyrics', { lyrics: 'la la' }],
  ])('shows the reason on screen once there is %s to fix', async (_field, draft) => {
    const wrapper = mountComposer();
    await wrapper.setProps({ disabledReason: 'Too short.' });
    const reason = () => wrapper.get('[data-testid="song-disabled-reason"]');
    expect(reason().classes()).toContain('tw-sr-only');
    await wrapper.setProps(draft);
    expect(reason().classes()).not.toContain('tw-sr-only');
    expect(reason().classes()).toContain('tw-text-error');
  });

  it('binds the lyrics editor to the lyrics model', async () => {
    const wrapper = mountComposer('', 'seed');
    const input = wrapper.get('[data-testid="lyrics-input"]');
    expect((input.element as HTMLTextAreaElement).value).toBe('seed');
    await input.setValue('edited');
    expect(wrapper.emitted('update:lyrics')!.at(-1)).toEqual(['edited']);
  });
});
