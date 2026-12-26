import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import StylesPanel from '@/components/Song/StylesPanel.vue';

const RESTING_TAGS = [
  'Indie folk, warm',
  'Synth-pop, dreamy',
  'Lo-fi hip hop, mellow',
  'Rock ballad, soaring',
  'Jazz, smoky',
  'Acoustic pop, hopeful',
  'Female vocal',
  '96 BPM',
];
const LIMIT_REASON = 'The style is at its 300 character limit. Remove a tag to add another.';

const mounted: { unmount: () => void }[] = [];

const mountPanel = (modelValue = '', hero = false) => {
  const wrapper = mount(StylesPanel, {
    props: {
      modelValue,
      hero,
      'onUpdate:modelValue': (value: string) => wrapper.setProps({ modelValue: value }),
    },
  });
  mounted.push(wrapper);
  return wrapper;
};

type Panel = ReturnType<typeof mountPanel>;
const tags = (wrapper: Panel) => wrapper.findAll('[data-testid="styles-tag"]');
const tagNames = (wrapper: Panel) => tags(wrapper).map((tag) => tag.text());
const tag = (wrapper: Panel, name: string) => tags(wrapper).find((item) => item.text() === name)!;
const search = (wrapper: Panel) => wrapper.get('[data-testid="styles-search"]');
const sound = (wrapper: Panel) => wrapper.get('[data-testid="styles-sound"]');
const toggle = (wrapper: Panel) => wrapper.get('[data-testid="styles-toggle"]');
const body = (wrapper: Panel) =>
  wrapper.get(`[id="${toggle(wrapper).attributes('aria-controls')}"]`);

describe('StylesPanel', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => mounted.splice(0).forEach((wrapper) => wrapper.unmount()));

  it('rests on the first eight tags with nothing selected', () => {
    const wrapper = mountPanel();
    expect(tagNames(wrapper)).toEqual(RESTING_TAGS);
    expect(wrapper.findAll('[aria-pressed="true"]')).toHaveLength(0);
    expect(sound(wrapper).text()).toBe('Your sound: pick a few tags');
    expect(sound(wrapper).attributes('title')).toBeUndefined();
  });

  it('adds and removes a tag while keeping the typed style', async () => {
    const wrapper = mountPanel('dusty tape');
    await tag(wrapper, 'Female vocal').trigger('click');
    expect(wrapper.props('modelValue')).toBe('dusty tape, Female vocal');
    expect(tag(wrapper, 'Female vocal').attributes('aria-pressed')).toBe('true');
    expect(sound(wrapper).text()).toBe('Your sound: dusty tape · female vocal');
    await tag(wrapper, 'Female vocal').trigger('click');
    expect(wrapper.props('modelValue')).toBe('dusty tape');
    expect(tag(wrapper, 'Female vocal').attributes('aria-pressed')).toBe('false');
  });

  it('searches every tag, ignoring case and surrounding spaces', async () => {
    const wrapper = mountPanel();
    expect(search(wrapper).attributes('aria-label')).toBe('Search 24 styles');
    await search(wrapper).setValue('  bpm ');
    expect(tagNames(wrapper)).toEqual(['96 BPM', '72 BPM', '120 BPM']);
  });

  it('says when no style matches the search', async () => {
    const wrapper = mountPanel();
    await search(wrapper).setValue(' polka ');
    expect(tags(wrapper)).toHaveLength(0);
    expect(wrapper.get('[role="status"]').text()).toBe(
      'No style matches "polka". You can still type it as your style.',
    );
  });

  it('keeps a tag picked from search on the resting row', async () => {
    const wrapper = mountPanel();
    await search(wrapper).setValue('duet');
    await tag(wrapper, 'Duet').trigger('click');
    await search(wrapper).setValue('');
    expect(tagNames(wrapper)).toEqual([...RESTING_TAGS, 'Duet']);
  });

  it('blocks a tag that would not fit and says why, leaving active tags removable', async () => {
    const full = `Female vocal, ${'a'.repeat(286)}`;
    const wrapper = mountPanel(full);
    const blocked = tag(wrapper, '96 BPM');
    expect(blocked.attributes('aria-disabled')).toBe('true');
    expect(blocked.attributes('title')).toBe(LIMIT_REASON);
    await blocked.trigger('click');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    expect(tag(wrapper, 'Female vocal').attributes('aria-disabled')).toBeUndefined();
  });

  it('rests closed on the start screen, without closing the docked panel', async () => {
    const hero = mountPanel('dusty tape', true);
    expect(toggle(hero).attributes('aria-expanded')).toBe('false');
    expect(sound(hero).text()).toBe('Your sound: dusty tape');
    expect(toggle(mountPanel()).attributes('aria-expanded')).toBe('true');

    await toggle(hero).trigger('click');
    expect(toggle(hero).attributes('aria-expanded')).toBe('true');
    expect(toggle(mountPanel('', true)).attributes('aria-expanded')).toBe('true');
  });

  it('remembers being collapsed for the session', async () => {
    const first = mountPanel();
    expect(toggle(first).attributes('aria-expanded')).toBe('true');
    await toggle(first).trigger('click');
    expect(toggle(first).attributes('aria-expanded')).toBe('false');
    expect(body(first).attributes('style')).toContain('display: none');

    const second = mountPanel();
    expect(toggle(second).attributes('aria-expanded')).toBe('false');
    await toggle(second).trigger('click');
    expect(mountPanel().get('[data-testid="styles-toggle"]').attributes('aria-expanded')).toBe(
      'true',
    );
  });
});
