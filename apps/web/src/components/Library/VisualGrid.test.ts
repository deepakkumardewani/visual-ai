import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import type { MediaAssetDto } from '@visual-ai/shared';

import VisualGrid from './VisualGrid.vue';

let counter = 0;
function makeAsset(overrides: Partial<MediaAssetDto> = {}): MediaAssetDto {
  counter += 1;
  return {
    id: `visual-${counter}`,
    type: 'image',
    feature: 'text-to-image',
    modelKey: 'm',
    title: `Print ${counter}`,
    url: `https://cdn.test/p${counter}.png`,
    creditsCharged: 1,
    saved: true,
    createdAt: '2020-01-01T00:00:00.000Z',
    ...overrides,
  } as MediaAssetDto;
}

const SafeImageStub = {
  name: 'SafeImage',
  props: ['src', 'alt', 'loading', 'draggable', 'placeholderLabel'],
  template: '<img data-testid="safe-image" />',
};

function mountGrid(props: { assets: MediaAssetDto[]; layout?: 'wall' | 'strip' }) {
  return mount(VisualGrid, { props, global: { stubs: { SafeImage: SafeImageStub } } });
}

describe('VisualGrid', () => {
  it('renders one print per asset with its aspect ratio, square when unknown', () => {
    const wide = makeAsset({ width: 200, height: 100 });
    const unknown = makeAsset();
    const wrapper = mountGrid({ assets: [wide, unknown] });
    const prints = wrapper.findAll('[data-testid="visual-grid-print"]');
    expect(prints).toHaveLength(2);
    expect(prints[0]!.attributes('data-asset-id')).toBe(wide.id);
    expect(prints[0]!.find('button span').attributes('style')).toContain('aspect-ratio: 2');
    expect(prints[1]!.find('button span').attributes('style')).toContain('aspect-ratio: 1');
  });

  it('loads the first six eagerly and the rest lazily', () => {
    const wrapper = mountGrid({ assets: Array.from({ length: 8 }, () => makeAsset()) });
    const loading = wrapper.findAllComponents(SafeImageStub).map((c) => c.props('loading'));
    expect(loading.slice(0, 6).every((value) => value === 'eager')).toBe(true);
    expect(loading.slice(6)).toEqual(['lazy', 'lazy']);
  });

  it('uses the poster for videos with a duration chip, and the prompt as alt text', () => {
    const video = makeAsset({
      type: 'video',
      url: 'https://cdn.test/v.mp4',
      posterUrl: 'https://cdn.test/poster.jpg',
      durationSec: 65,
      prompt: 'a fox',
    });
    const wrapper = mountGrid({ assets: [video] });
    const image = wrapper.getComponent(SafeImageStub);
    expect(image.props('src')).toBe('https://cdn.test/poster.jpg');
    expect(image.props('alt')).toBe('a fox');
    expect(image.props('placeholderLabel')).toBe('Video');
    expect(wrapper.text()).toContain('1:05');
    expect(wrapper.text()).toContain('video');
  });

  it('falls back to the title for alt text and shows a zero duration for undated videos', () => {
    const video = makeAsset({ type: 'video', title: 'Clip' });
    const image = makeAsset({ title: 'Still' });
    const wrapper = mountGrid({ assets: [video, image] });
    const [first, second] = wrapper.findAllComponents(SafeImageStub);
    expect(first!.props('alt')).toBe('Clip');
    expect(first!.props('src')).toBe('');
    expect(second!.props('alt')).toBe('Still');
    expect(second!.props('placeholderLabel')).toBe('Image');
    expect(wrapper.text()).toContain('0:00');
  });

  it('applies strip flex by aspect ratio only in the strip layout', () => {
    const asset = makeAsset({ width: 300, height: 100 });
    const strip = mountGrid({ assets: [asset], layout: 'strip' });
    expect(strip.get('[data-testid="visual-grid-print"]').attributes('style')).toMatch(
      /flex-grow: 3;\s*flex-shrink: 1/,
    );
    const wall = mountGrid({ assets: [asset] });
    expect(wall.get('[data-testid="visual-grid-print"]').attributes('style')).toBeUndefined();
  });

  it('emits open, favorite (toggled) and more (with the button)', async () => {
    const plain = makeAsset();
    const liked = makeAsset({ favorite: true });
    const wrapper = mountGrid({ assets: [plain, liked] });
    const prints = wrapper.findAll('[data-testid="visual-grid-print"]');

    await prints[0]!.find('button[aria-label^="Open"]').trigger('click');
    expect(wrapper.emitted('open')![0]).toEqual([plain]);

    await prints[0]!.get('[data-testid="visual-grid-favorite"]').trigger('click');
    await prints[1]!.get('[data-testid="visual-grid-favorite"]').trigger('click');
    expect(wrapper.emitted('favorite')).toEqual([
      [plain, true],
      [liked, false],
    ]);

    const more = prints[0]!.get('[data-testid="visual-grid-more"]');
    await more.trigger('click');
    expect(wrapper.emitted('more')![0]).toEqual([plain, more.element]);
  });

  it('reports pressed state, shows the prompt, and marks only favorites with a heart', () => {
    const liked = makeAsset({ favorite: true, prompt: 'sunset' });
    const plain = makeAsset();
    const wrapper = mountGrid({ assets: [liked, plain] });
    const prints = wrapper.findAll('[data-testid="visual-grid-print"]');
    expect(prints[0]!.get('[data-testid="visual-grid-favorite"]').attributes('aria-pressed')).toBe(
      'true',
    );
    expect(prints[0]!.text()).toContain('sunset');
    expect(prints[0]!.find('span[aria-hidden="true"]').exists()).toBe(true);
    expect(prints[1]!.find('span[aria-hidden="true"]').exists()).toBe(false);
  });

  it('plays the arrival only once per print across re-renders', async () => {
    const fresh = makeAsset({ createdAt: new Date().toISOString() });
    const wrapper = mountGrid({ assets: [fresh] });
    const print = () => wrapper.get('[data-testid="visual-grid-print"]');
    expect(print().classes()).toContain('visual-grid-arrive');
    await wrapper.setProps({ assets: [fresh, makeAsset()] });
    expect(print().classes()).toContain('visual-grid-arrive');
    const remounted = mountGrid({ assets: [fresh] });
    expect(remounted.get('[data-testid="visual-grid-print"]').classes()).not.toContain(
      'visual-grid-arrive',
    );
  });
});
