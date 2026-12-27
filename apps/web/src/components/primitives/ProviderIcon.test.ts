import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import ProviderIcon from '@/components/primitives/ProviderIcon.vue';

describe('ProviderIcon', () => {
  it('renders logo image for known providers', () => {
    const wrapper = mount(ProviderIcon, { props: { provider: 'openai' } });
    const img = wrapper.find('img');
    expect(img.exists()).toBe(true);
    expect(img.attributes('src')).toBeTruthy();
  });

  it('renders intentional lettermark for providers without a brand mark', () => {
    const wrapper = mount(ProviderIcon, { props: { provider: 'zimage' } });
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.text()).toBe('Z');
  });

  it('draws the voice glyph instead of an initial, but never over a real brand mark', () => {
    const unbranded = mount(ProviderIcon, { props: { provider: 'inworld', glyph: 'voice' } });
    expect(unbranded.find('[data-testid="provider-glyph"]').exists()).toBe(true);
    expect(unbranded.text()).toBe('');

    const branded = mount(ProviderIcon, { props: { provider: 'minimax', glyph: 'voice' } });
    expect(branded.find('img').exists()).toBe(true);
    expect(branded.find('[data-testid="provider-glyph"]').exists()).toBe(false);
  });

  it('draws the video glyph for Alibaba and the real mark for Pruna', () => {
    const alibaba = mount(ProviderIcon, { props: { provider: 'alibaba', glyph: 'video' } });
    expect(alibaba.find('[data-testid="provider-glyph"] path').attributes('d')).toBeTruthy();
    expect(alibaba.text()).toBe('');

    const pruna = mount(ProviderIcon, { props: { provider: 'pruna', glyph: 'video' } });
    expect(pruna.find('img').exists()).toBe(true);
  });

  it('falls back to lettermark for unknown providers', () => {
    const wrapper = mount(ProviderIcon, { props: { provider: 'unknown-co' } });
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.text()).toBe('U');
  });

  it('falls back to lettermark when image fails to load', async () => {
    const wrapper = mount(ProviderIcon, { props: { provider: 'openai' } });
    await wrapper.find('img').trigger('error');
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.text()).toBe('O');
  });
});
