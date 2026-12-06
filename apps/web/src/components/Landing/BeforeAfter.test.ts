import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import BeforeAfter from '@/components/Landing/BeforeAfter.vue';

const sliderStub = {
  template: '<div class="slider"><slot /></div>',
};

describe('BeforeAfter', () => {
  it('renders before and after images', () => {
    const wrapper = mount(BeforeAfter, {
      props: {
        before: 'https://cdn.example.com/before.jpg',
        after: 'https://cdn.example.com/after.jpg',
      },
      global: {
        stubs: { ImgComparisonSlider: sliderStub },
      },
    });

    const srcs = wrapper.findAll('img').map((img) => img.attributes('src'));
    expect(srcs).toContain('https://cdn.example.com/before.jpg');
    expect(srcs).toContain('https://cdn.example.com/after.jpg');
  });

  it('uses custom labels and a fill frame', () => {
    const wrapper = mount(BeforeAfter, {
      props: {
        before: 'https://cdn.example.com/before.jpg',
        after: 'https://cdn.example.com/after.jpg',
        beforeLabel: 'Original',
        afterLabel: 'Restored',
        fill: true,
      },
      global: { stubs: { ImgComparisonSlider: sliderStub } },
    });

    expect(wrapper.get('figure').classes()).toContain('ba--fill');
    expect(wrapper.text()).toContain('Original');
    expect(wrapper.text()).toContain('Restored');
  });

  it('hides the skeleton after load or error', async () => {
    const wrapper = mount(BeforeAfter, {
      props: {
        before: 'https://cdn.example.com/before.jpg',
        after: 'https://cdn.example.com/after.jpg',
      },
      global: { stubs: { ImgComparisonSlider: sliderStub } },
    });

    expect(wrapper.find('.ba__skeleton').exists()).toBe(true);
    await wrapper.get('img[alt="Original image, before processing"]').trigger('load');
    await wrapper.get('img[alt="Result, after processing with Visual AI"]').trigger('error');
    expect(wrapper.find('.ba__skeleton').exists()).toBe(false);
  });

  it('skips fill styles without a shadow root and reapplies when fill turns on', async () => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0);
      return 0;
    });
    const wrapper = mount(BeforeAfter, {
      props: {
        before: 'https://cdn.example.com/before.jpg',
        after: 'https://cdn.example.com/after.jpg',
        fill: false,
      },
      global: { stubs: { ImgComparisonSlider: sliderStub } },
    });

    expect(wrapper.get('figure').classes()).not.toContain('ba--fill');
    await wrapper.setProps({ fill: true });
    expect(wrapper.get('figure').classes()).toContain('ba--fill');
    vi.unstubAllGlobals();
  });

  it('marks the first stage image eager with high priority and uses one figcaption', () => {
    const wrapper = mount(BeforeAfter, {
      props: { before: '/b.webp', after: '/a.webp', eager: true, alt: 'Old print' },
      global: { stubs: { ImgComparisonSlider: sliderStub } },
    });

    for (const img of wrapper.findAll('img')) {
      expect(img.attributes('loading')).toBeUndefined();
      expect(img.attributes('fetchpriority')).toBe('high');
    }
    expect(wrapper.findAll('figcaption')).toHaveLength(1);
    expect(wrapper.findAll('figcaption [aria-hidden="true"]')).toHaveLength(2);
    expect(wrapper.findAll('img')[0].attributes('alt')).toBe('Old print, before');
  });

  it('lazy loads by default and exposes setValue', () => {
    const wrapper = mount(BeforeAfter, {
      props: { before: '/b.webp', after: '/a.webp' },
      global: { stubs: { ImgComparisonSlider: sliderStub } },
    });
    expect(wrapper.find('img').attributes('loading')).toBe('lazy');
    (wrapper.vm as unknown as { setValue: (n: number) => void }).setValue(62);
    expect((wrapper.vm as unknown as { position: number }).position).toBe(62);
  });
});
