import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { MEDIA_PROMPT_MAX_CHARS, type MusicStudioModelKey } from '@visual-ai/shared';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import DurationControl from '@/components/Music/DurationControl.vue';
import MusicComposer from '@/components/Music/MusicComposer.vue';

enableAutoUnmount(afterEach);

const mountComposer = (modelKey: MusicStudioModelKey, overrides: Record<string, unknown> = {}) =>
  mount(MusicComposer, {
    props: {
      modelKey,
      modelLabel: 'Test model',
      provider: 'Test provider',
      cost: 12,
      prompt: '',
      moods: [],
      genres: [],
      durationSec: 30,
      negativePrompt: '',
      steps: 8,
      cfgScale: 1,
      ...overrides,
    },
  });

type Wrapper = ReturnType<typeof mountComposer>;
const chip = (wrapper: Wrapper, row: string, label: string) => {
  const match = wrapper
    .get(`[data-testid="${row}"]`)
    .findAll('button')
    .find((button) => button.text() === label);
  if (!match) throw new Error(`no "${label}" chip in ${row}`);
  return match;
};

describe('MusicComposer', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('counts the prompt that is sent, picks included', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { prompt: 'abc' });
    expect(wrapper.text()).toContain('3 /');
    await wrapper.setProps({ moods: ['Dreamy'] });
    expect(wrapper.text()).toContain(`${'abc, dreamy'.length} /`);
  });

  it('toggles a mood without touching the typed prompt', async () => {
    const wrapper = mountComposer('LYRIA_2', { prompt: 'abc' });
    expect(chip(wrapper, 'mood-chips', 'Auto mood').attributes('aria-pressed')).toBe('true');
    await chip(wrapper, 'mood-chips', 'Dreamy').trigger('click');
    expect(wrapper.emitted('update:moods')?.[0]).toEqual([['Dreamy']]);
    expect(wrapper.emitted('update:prompt')).toBeUndefined();

    await wrapper.setProps({ moods: ['Dreamy'] });
    expect(chip(wrapper, 'mood-chips', 'Dreamy').attributes('aria-pressed')).toBe('true');
    expect(chip(wrapper, 'mood-chips', 'Auto mood').attributes('aria-pressed')).toBe('false');
  });

  it('blocks a pick beyond the limit and says why', async () => {
    const moods = ['Mellow', 'Dreamy'];
    const wrapper = mountComposer('LYRIA_2', { moods });
    const tense = chip(wrapper, 'mood-chips', 'Tense');
    expect(tense.attributes('aria-disabled')).toBe('true');
    expect(tense.attributes('title')).toBe('Pick up to 2. Remove one to choose another.');
    await tense.trigger('click');
    expect(wrapper.emitted('update:moods')).toBeUndefined();
  });

  it('emits prompt edits typed in the textarea', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25');
    await wrapper.get('[data-testid="music-prompt"]').setValue('warm pads');
    expect(wrapper.emitted('update:prompt')?.[0]).toEqual(['warm pads']);
  });

  it('opens the model picker from the model pill and generates from the button', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { prompt: 'abc' });
    const pill = wrapper
      .get('[data-testid="music-action-row"]')
      .findAll('button')
      .find((button) => button.text().includes('Test model'));
    await pill?.trigger('click');
    expect(wrapper.emitted('open-model')).toHaveLength(1);
    await wrapper.get('[data-testid="studio-generate"]').trigger('click');
    expect(wrapper.emitted('generate')).toHaveLength(1);
  });

  it('keeps the action row identical while a job runs', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { prompt: 'abc' });
    const label = wrapper.get('[data-testid="studio-generate"]').text();
    await wrapper.setProps({ busy: true });
    expect(wrapper.get('[data-testid="studio-generate"]').text()).toBe(label);
  });

  it('picks a length from the row, and Auto clears it', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25');
    await chip(wrapper, 'length-chips', '1:00').trigger('click');
    await chip(wrapper, 'length-chips', 'Auto duration').trigger('click');
    expect(wrapper.emitted('update:durationSec')).toEqual([[60], [null]]);
  });

  it('shows duration and advanced controls, but no avoid field, for Stable Audio', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25');
    expect(wrapper.find('[data-testid="length-chips"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="music-avoid"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="music-advanced"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="lyria-hint"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="instrumental-note"]').exists()).toBe(false);

    const [steps, cfg] = wrapper.findAll('[data-testid="music-advanced"] input[type="number"]');
    await steps.setValue('12');
    await cfg.setValue('3');
    expect(wrapper.emitted('update:steps')?.[0]).toEqual([12]);
    expect(wrapper.emitted('update:cfgScale')?.[0]).toEqual([3]);
  });

  it('sets an exact duration from the duration pill', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { durationSec: null });
    const pill = wrapper.get(
      '[data-testid="music-action-row"] [aria-label="Duration: Auto duration"]',
    );
    await pill.trigger('click');
    await flushPromises(); // the popover mounts its panel after opening
    const control = wrapper.findComponent(DurationControl);
    expect(control.props('min')).toBeLessThan(control.props('max'));
    await control.vm.$emit('update:modelValue', 60);
    expect(wrapper.emitted('update:durationSec')?.[0]).toEqual([60]);
  });

  it('shows the avoid field for Lyria and relays its value', async () => {
    const wrapper = mountComposer('LYRIA_2');
    await wrapper.get('[data-testid="music-avoid"]').setValue('drums');
    expect(wrapper.emitted('update:negativePrompt')?.[0]).toEqual(['drums']);
  });

  it('hides duration and advanced for Lyria and shows the English hint', () => {
    const wrapper = mountComposer('LYRIA_2');
    expect(wrapper.find('[data-testid="length-chips"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="music-action-row"]').text()).not.toContain('duration');
    expect(wrapper.find('[data-testid="music-advanced"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="lyria-hint"]').text()).toContain('English');
  });

  it('shows the instrumental note for Minimax and hides the hint', () => {
    const wrapper = mountComposer('MINIMAX_MUSIC_26');
    expect(wrapper.get('[data-testid="instrumental-note"]').text()).toContain('Instrumental only');
    expect(wrapper.find('[data-testid="lyria-hint"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="music-advanced"]').exists()).toBe(false);
  });

  it('never allows a prompt beyond the shared maximum', () => {
    const max = Number(
      mountComposer('STABLE_AUDIO_25').get('[data-testid="music-prompt"]').attributes('maxlength'),
    );
    expect(max).toBeLessThanOrEqual(MEDIA_PROMPT_MAX_CHARS);
    expect(max).toBeGreaterThan(0);
  });

  it('relays mood and genre picks and keeps the picked length', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25');
    await chip(wrapper, 'genre-chips', 'Ambient').trigger('click');
    await chip(wrapper, 'mood-chips', 'Tense').trigger('click');
    expect(wrapper.emitted('update:genres')).toEqual([[['Ambient']]]);
    expect(wrapper.emitted('update:moods')).toEqual([[['Tense']]]);
    expect(wrapper.emitted('update:durationSec')).toBeUndefined();
  });

  it('returns to Auto duration from the duration pill', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { durationSec: 60 });
    await wrapper.get('[aria-label="Duration: 1:00"]').trigger('click');
    await flushPromises();
    const auto = new DOMWrapper(document.body).get('[data-testid="duration-auto"]');
    expect(auto.attributes('aria-pressed')).toBe('false');
    await auto.trigger('click');
    expect(wrapper.emitted('update:durationSec')).toEqual([[null]]);
  });

  it('starts the exact control at the model default while duration is Auto', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { durationSec: null });
    await wrapper.get('[aria-label="Duration: Auto duration"]').trigger('click');
    await flushPromises();
    const control = wrapper.findComponent(DurationControl);
    expect(control.props('modelValue')).toBe(30);
  });

  it('blocks Generate and describes why when it cannot run', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { disabledReason: 'Write a prompt first.' });
    const generate = wrapper.get('[data-testid="studio-generate"]');
    expect(generate.attributes('aria-disabled')).toBe('true');
    const reasonId = generate.attributes('aria-describedby');
    expect(wrapper.get(`[id="${reasonId}"]`).text()).toBe('Write a prompt first.');
    await generate.trigger('click');
    expect(wrapper.emitted('generate')).toBeUndefined();
  });

  it('shows the reason on screen once there is a prompt to fix', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { disabledReason: 'Too long.' });
    const reason = () => wrapper.get('[data-testid="music-disabled-reason"]');
    expect(reason().classes()).toContain('tw-sr-only');
    await wrapper.setProps({ prompt: 'warm pads' });
    expect(reason().classes()).not.toContain('tw-sr-only');
    expect(reason().classes()).toContain('tw-text-error');
  });

  it('keeps the Generate label and ignores clicks while busy', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { busy: true });
    const generate = wrapper.get('[data-testid="studio-generate"]');
    expect(generate.text()).toMatch(/^Generate\s+12$/);
    expect(generate.attributes('aria-busy')).toBe('true');
    await generate.trigger('click');
    expect(wrapper.emitted('generate')).toBeUndefined();
  });

  it('updates the cost badge as soon as the cost changes', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25');
    expect(wrapper.find('[aria-label="12 credits"]').exists()).toBe(true);
    await wrapper.setProps({ cost: 34 });
    expect(wrapper.find('[aria-label="34 credits"]').exists()).toBe(true);
  });

  it('is the dock target in the split layout only', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25');
    expect(wrapper.attributes('data-studio-dock-target')).toBe('');
    await wrapper.setProps({ hero: true });
    expect(wrapper.attributes('data-studio-dock-target')).toBeUndefined();
  });

  it('flags a prompt that picks push over the limit', async () => {
    const wrapper = mountComposer('STABLE_AUDIO_25', { prompt: 'a'.repeat(2000) });
    const count = () => wrapper.get('[data-testid="music-prompt"] + p');
    expect(count().text()).toBe('2000 / 2000');
    expect(count().classes()).not.toContain('tw-text-error');
    await wrapper.setProps({ moods: ['Dreamy'] });
    expect(count().text()).toBe('2008 / 2000');
    expect(count().classes()).toContain('tw-text-error');
  });
});
