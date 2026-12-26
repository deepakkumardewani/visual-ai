import { DOMWrapper, enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import type { MusicStudioModelKey } from '@visual-ai/shared';
import { afterEach, describe, expect, it } from 'vitest';

import MoodGenreChips from '@/components/Music/MoodGenreChips.vue';

enableAutoUnmount(afterEach);

interface ChipProps {
  modelKey?: MusicStudioModelKey;
  moods?: string[];
  genres?: string[];
  durationSec?: number | null;
}

// Attached to the document because the genre popover teleports its panel to <body>.
const mountChips = (overrides: ChipProps = {}) =>
  mount(MoodGenreChips, {
    attachTo: document.body,
    props: {
      modelKey: 'STABLE_AUDIO_25',
      moods: [],
      genres: [],
      durationSec: null,
      ...overrides,
    },
  });

type Wrapper = ReturnType<typeof mountChips>;
type Scope = Pick<DOMWrapper<Element>, 'findAll'>;

const chipsIn = (scope: Scope) => scope.findAll('[data-testid="music-chip"]');

const chipIn = (scope: Scope, label: string) => {
  const match = chipsIn(scope).find((button) => button.text() === label);
  if (!match) throw new Error(`no "${label}" chip`);
  return match;
};

const row = (wrapper: Wrapper, testId: string) => wrapper.get(`[data-testid="${testId}"]`);
const labelsIn = (scope: Scope) => chipsIn(scope).map((button) => button.text());
const morePill = (wrapper: Wrapper) =>
  row(wrapper, 'genre-chips').get('[data-testid="pill-button"]');
const body = () => new DOMWrapper(document.body);

const openGenrePopover = async (wrapper: Wrapper) => {
  await morePill(wrapper).trigger('click');
  await flushPromises();
  return body().get('[data-testid="genre-popover"]');
};

describe('MoodGenreChips', () => {
  it('presses every Auto chip when nothing is picked', () => {
    const wrapper = mountChips();
    expect(chipIn(wrapper, 'Auto mood').attributes('aria-pressed')).toBe('true');
    expect(chipIn(wrapper, 'Auto genre').attributes('aria-pressed')).toBe('true');
    expect(chipIn(wrapper, 'Auto duration').attributes('aria-pressed')).toBe('true');
  });

  it('clears the moods from the Auto mood chip', async () => {
    const wrapper = mountChips({ moods: ['Dreamy', 'Tense'] });
    await chipIn(wrapper, 'Auto mood').trigger('click');
    expect(wrapper.emitted('update:moods')).toEqual([[[]]]);
  });

  it('clears the genres from the Auto genre chip', async () => {
    const wrapper = mountChips({ genres: ['Ambient'] });
    expect(chipIn(wrapper, 'Auto genre').attributes('aria-pressed')).toBe('false');
    await chipIn(wrapper, 'Auto genre').trigger('click');
    expect(wrapper.emitted('update:genres')).toEqual([[[]]]);
  });

  it('adds a second mood next to the first', async () => {
    const wrapper = mountChips({ moods: ['Mellow'] });
    await chipIn(wrapper, 'Playful').trigger('click');
    expect(wrapper.emitted('update:moods')).toEqual([[['Mellow', 'Playful']]]);
  });

  it('removes a genre that is clicked again', async () => {
    const wrapper = mountChips({ genres: ['Synthwave', 'Ambient'] });
    await chipIn(wrapper, 'Synthwave').trigger('click');
    expect(wrapper.emitted('update:genres')).toEqual([[['Ambient']]]);
  });

  it('blocks a third genre and says why', async () => {
    const wrapper = mountChips({ genres: ['Synthwave', 'Ambient'] });
    const third = chipIn(wrapper, 'Cinematic');
    expect(third.attributes('aria-disabled')).toBe('true');
    expect(third.attributes('title')).toBe('Pick up to 2. Remove one to choose another.');
    expect(chipIn(wrapper, 'Ambient').attributes('aria-disabled')).toBeUndefined();
    await third.trigger('click');
    expect(wrapper.emitted('update:genres')).toBeUndefined();
  });

  it('shows five genres inline and counts the rest on the more pill', () => {
    const wrapper = mountChips();
    expect(labelsIn(row(wrapper, 'genre-chips'))).toEqual([
      'Auto genre',
      'Synthwave',
      'Lo-fi hip hop',
      'Ambient',
      'Cinematic',
      'Bossa nova',
    ]);
    expect(morePill(wrapper).text()).toBe('19 more');
  });

  it('brings a genre picked from the popover into the inline row', () => {
    const wrapper = mountChips({ genres: ['Jazz'] });
    expect(chipIn(row(wrapper, 'genre-chips'), 'Jazz').attributes('aria-pressed')).toBe('true');
    expect(morePill(wrapper).text()).toBe('18 more');
  });

  it('lists all 24 genres in the popover with the pick limit', async () => {
    const popover = await openGenrePopover(mountChips());
    expect(chipsIn(popover)).toHaveLength(24);
    expect(popover.text()).toContain('Pick up to 2');
    expect(popover.get('[data-testid="genre-search"]').attributes('aria-label')).toBe(
      'Search 24 genres',
    );
  });

  it('adds a genre picked in the popover', async () => {
    const wrapper = mountChips();
    const popover = await openGenrePopover(wrapper);
    await chipIn(popover, 'Techno').trigger('click');
    expect(wrapper.emitted('update:genres')).toEqual([[['Techno']]]);
  });

  it('blocks a third genre inside the popover too', async () => {
    const wrapper = mountChips({ genres: ['Jazz', 'Dub'] });
    const popover = await openGenrePopover(wrapper);
    const third = chipIn(popover, 'Techno');
    expect(third.attributes('aria-disabled')).toBe('true');
    expect(third.attributes('title')).toBe('Pick up to 2. Remove one to choose another.');
    await third.trigger('click');
    expect(wrapper.emitted('update:genres')).toBeUndefined();
  });

  it('searches genres ignoring case and surrounding spaces', async () => {
    const popover = await openGenrePopover(mountChips());
    await popover.get('[data-testid="genre-search"]').setValue('  HOP ');
    expect(labelsIn(popover)).toEqual(['Lo-fi hip hop', 'Trip hop']);
  });

  it('keeps every genre listed for a blank search', async () => {
    const popover = await openGenrePopover(mountChips());
    await popover.get('[data-testid="genre-search"]').setValue('   ');
    expect(chipsIn(popover)).toHaveLength(24);
  });

  it('says so when no genre matches the search', async () => {
    const popover = await openGenrePopover(mountChips());
    await popover.get('[data-testid="genre-search"]').setValue(' polka ');
    expect(chipsIn(popover)).toHaveLength(0);
    expect(popover.text()).toContain(
      'No genre matches "polka". You can still write it in the prompt.',
    );
  });

  it('clears the genres and closes the popover from the clear action', async () => {
    const wrapper = mountChips({ genres: ['Jazz'] });
    const popover = await openGenrePopover(wrapper);
    await popover.get('[data-testid="genre-clear"]').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('update:genres')).toEqual([[[]]]);
    expect(morePill(wrapper).attributes('aria-expanded')).toBe('false');
  });

  it('offers Auto and the Stable Audio length presets', () => {
    const wrapper = mountChips();
    expect(labelsIn(row(wrapper, 'length-chips'))).toEqual([
      'Auto duration',
      '0:30',
      '1:00',
      '2:00',
      '3:10',
    ]);
  });

  it('presses only the chosen length', () => {
    const wrapper = mountChips({ durationSec: 120 });
    const pressed = chipsIn(row(wrapper, 'length-chips')).filter(
      (button) => button.attributes('aria-pressed') === 'true',
    );
    expect(pressed.map((button) => button.text())).toEqual(['2:00']);
  });

  it.each<MusicStudioModelKey>(['LYRIA_2', 'MINIMAX_MUSIC_26'])(
    'has no length row for %s',
    (modelKey) => {
      const wrapper = mountChips({ modelKey });
      expect(wrapper.find('[data-testid="length-chips"]').exists()).toBe(false);
      expect(wrapper.find('[data-testid="mood-chips"]').exists()).toBe(true);
    },
  );
});
