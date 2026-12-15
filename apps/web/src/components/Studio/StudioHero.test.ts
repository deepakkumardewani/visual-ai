import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import StudioHero from '@/components/Studio/StudioHero.vue';

const baseProps = { eyebrow: 'Video', heading: 'What will you make?', lede: 'Describe a clip.' };

describe('StudioHero', () => {
  it('renders the eyebrow, heading and lede', () => {
    const wrapper = mount(StudioHero, { props: baseProps });

    expect(wrapper.get('h1').text()).toBe('What will you make?');
    expect(wrapper.text()).toContain('Video');
    expect(wrapper.text()).toContain('Describe a clip.');
  });

  it('renders the composer slot inside the dock source wrapper', () => {
    const wrapper = mount(StudioHero, {
      props: baseProps,
      slots: { default: '<textarea data-testid="composer" />' },
    });

    const source = wrapper.get('[data-studio-dock-source]');
    expect(source.find('[data-testid="composer"]').exists()).toBe(true);
  });

  it('omits the example row when there are no tries', () => {
    const wrapper = mount(StudioHero, { props: baseProps });

    expect(wrapper.find('[data-testid="studio-hero-tries"]').exists()).toBe(false);
  });

  it('lists each example prompt and emits try with the clicked prompt', async () => {
    const wrapper = mount(StudioHero, {
      props: { ...baseProps, tries: ['A fox in snow', 'Neon city'] },
    });

    const buttons = wrapper.findAll('[data-testid="studio-hero-tries"] button');
    expect(buttons.map((b) => b.text())).toEqual(['A fox in snow', 'Neon city']);
    expect(buttons[0].attributes('type')).toBe('button');

    await buttons[1].trigger('click');
    expect(wrapper.emitted('try')).toEqual([['Neon city']]);
  });

  it('plays the arrival only when intro is set', () => {
    const still = mount(StudioHero, { props: baseProps });
    const intro = mount(StudioHero, { props: { ...baseProps, intro: true } });

    expect(still.find('.hero-intro').exists()).toBe(false);
    expect(intro.find('.hero-intro').exists()).toBe(true);
  });
});
