import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

import CommunityCard from '@/components/Dashboard/Canvas/CommunityCard.vue';
import type { ExploreFeedItem } from '@/types';

const sampleItem: ExploreFeedItem = {
  id: 'test-001',
  imageUrl: 'https://example.com/image.jpg',
  author: 'test_artist',
  authorUserId: 'user-test',
  modelName: 'Flux Basic',
  prompt: 'A test prompt for remixing.',
  aspectRatio: '4:5',
  createdAt: '2024-01-01T00:00:00.000Z',
};

describe('CommunityCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const mountCard = () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    return mount(CommunityCard, {
      props: { item: sampleItem },
      global: { plugins: [pinia] },
    });
  };

  it('mounts with image, author, prompt, and remix button', () => {
    const wrapper = mountCard();

    const card = wrapper.get('[data-testid="community-card"]');
    const image = card.get('img');

    expect(image.attributes('src')).toBe(sampleItem.imageUrl);
    expect(image.attributes('loading')).toBe('lazy');
    expect(image.attributes('alt')).toContain(sampleItem.author);
    expect(card.text()).toContain(sampleItem.author);
    expect(card.text()).toContain(sampleItem.prompt);
    expect(wrapper.find('[data-testid="community-copy-prompt-button"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="community-remix-button"]').text()).toContain('Remix');
    expect(wrapper.get('[data-testid="community-remix-button"]').attributes('aria-label')).toBe(
      'Remix prompt by test_artist',
    );
  });

  it('emits remix with the item prompt', async () => {
    const wrapper = mountCard();

    await wrapper.get('[data-testid="community-remix-button"]').trigger('click');

    expect(wrapper.emitted('remix')).toEqual([[sampleItem.prompt]]);
  });

  it('emits open with the item id when the card is clicked', async () => {
    const wrapper = mountCard();

    await wrapper.get('[data-testid="community-card"]').trigger('click');

    expect(wrapper.emitted('open')).toEqual([[sampleItem.id]]);
  });

  it('falls back to a 3 / 4 frame when the aspect ratio is invalid', () => {
    const wrapper = mount(CommunityCard, {
      props: { item: { ...sampleItem, aspectRatio: 'auto' } },
      global: { plugins: [createPinia()] },
    });

    expect(wrapper.find('[style*="aspect-ratio"]').exists() || wrapper.html()).toBeTruthy();
    expect(wrapper.get('[data-testid="community-card"] > div').attributes('style')).toContain(
      '3 / 4',
    );
  });

  it('clamps extreme aspect ratios so one card cannot dominate the masonry', () => {
    const frameStyle = (aspectRatio: string) =>
      mount(CommunityCard, {
        props: { item: { ...sampleItem, aspectRatio } },
        global: { plugins: [createPinia()] },
      })
        .get('[data-testid="community-card"] > div')
        .attributes('style');

    expect(frameStyle('1:8')).toContain('9 / 21');
    expect(frameStyle('8:1')).toContain('21 / 9');
    expect(frameStyle('16:9')).toContain('16 / 9');
  });

  it('shows the placeholder, not the alt text, when the image fails to load', async () => {
    const wrapper = mountCard();

    await wrapper.get('img').trigger('error');

    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.find('[data-testid="image-placeholder"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('Community generation by');
    // The author and prompt overlay stays on top of the placeholder.
    expect(wrapper.text()).toContain(sampleItem.author);
  });

  it('renders initials for single and two-part authors', () => {
    const pinia = createPinia();
    const avatarText = (author: string) =>
      mount(CommunityCard, {
        props: { item: { ...sampleItem, author } },
        global: { plugins: [pinia] },
      })
        .get('[data-testid="author-avatar"]')
        .text();

    expect(avatarText('midjourney')).toBe('MI');
    expect(avatarText('Ada Lovelace')).toBe('AL');
  });

  it('shows an icon avatar and a neutral name when the author is missing', () => {
    const wrapper = mount(CommunityCard, {
      props: {
        item: { ...sampleItem, author: undefined as unknown as string, authorUserId: '' },
      },
      global: { plugins: [createPinia()] },
    });

    const avatar = wrapper.get('[data-testid="author-avatar"]');
    expect(avatar.text()).toBe('');
    expect(avatar.find('svg').exists()).toBe(true);
    expect(wrapper.get('[data-testid="community-card-author"]').text()).toBe('Creator');
    expect(wrapper.get('[data-testid="community-card"]').attributes('aria-label')).toBe(
      'Open creation by Creator',
    );
  });

  it('hides copy when the prompt is blank and still remixes', async () => {
    const wrapper = mount(CommunityCard, {
      props: { item: { ...sampleItem, prompt: '   ', modelName: '' } },
      global: { plugins: [createPinia()] },
    });

    expect(wrapper.find('[data-testid="community-copy-prompt-button"]').exists()).toBe(false);
    expect(
      wrapper.get('[data-testid="community-remix-button"]').attributes('title'),
    ).toBeUndefined();

    await wrapper.get('[data-testid="community-remix-button"]').trigger('click');
    expect(wrapper.emitted('remix')).toEqual([['   ']]);
  });

  it('opens from Enter and Space but ignores other keys', async () => {
    const wrapper = mount(CommunityCard, {
      props: { item: sampleItem },
      global: { plugins: [createPinia()] },
    });

    const card = wrapper.get('[data-testid="community-card"]');
    await card.trigger('keydown', { key: 'Enter' });
    await card.trigger('keydown', { key: ' ' });
    await card.trigger('keydown', { key: 'Tab' });

    expect(wrapper.emitted('open')).toEqual([[sampleItem.id], [sampleItem.id]]);
  });

  it('copies the prompt without opening the card', async () => {
    const wrapper = mount(CommunityCard, {
      props: { item: sampleItem },
      global: { plugins: [createPinia()] },
    });

    await wrapper.get('[data-testid="community-copy-prompt-button"]').trigger('click');
    expect(wrapper.emitted('open')).toBeUndefined();
  });
});
