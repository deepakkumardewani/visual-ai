import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import SafeImage from '@/components/primitives/SafeImage.vue';

const SRC = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';
const ALT = 'Community generation by Ada: a very long prompt';

function mountImage(props: Partial<InstanceType<typeof SafeImage>['$props']> = {}) {
  return mount(SafeImage, { props: { src: SRC, alt: ALT, ...props } });
}

describe('SafeImage', () => {
  it('keeps the <img> mounted while a real src is loading', async () => {
    const wrapper = mountImage();
    await wrapper.vm.$nextTick();

    const img = wrapper.get('img');
    expect(img.attributes('src')).toBe(SRC);
    expect(img.attributes('alt')).toBe(ALT);
    expect(img.attributes('loading')).toBe('lazy');
    expect(wrapper.attributes('data-image-state')).toBe('loading');
    expect(wrapper.find('[data-testid="image-placeholder"]').exists()).toBe(false);
  });

  it('marks the image loaded on load', async () => {
    const wrapper = mountImage();
    await wrapper.get('img').trigger('load');
    expect(wrapper.attributes('data-image-state')).toBe('loaded');
  });

  it('swaps a broken image for the placeholder so alt text never renders', async () => {
    const wrapper = mountImage();
    await wrapper.get('img').trigger('error');

    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.text()).not.toContain(ALT);
    expect(wrapper.get('[data-testid="image-placeholder"]').attributes('aria-label')).toBe(
      'Image unavailable',
    );
  });

  it('renders the placeholder without ever mounting an <img> for a missing src', () => {
    for (const src of ['', null, undefined]) {
      const wrapper = mountImage({ src });
      expect(wrapper.find('img').exists()).toBe(false);
      expect(wrapper.find('[data-testid="image-placeholder"]').exists()).toBe(true);
    }
  });

  it('retries with a fresh <img> when the src changes after an error', async () => {
    const wrapper = mountImage();
    await wrapper.get('img').trigger('error');

    await wrapper.setProps({ src: `${SRC}?v=2` });
    expect(wrapper.get('img').attributes('src')).toBe(`${SRC}?v=2`);
    expect(wrapper.attributes('data-image-state')).toBe('loading');
  });

  it('forwards fit, img classes, loading, draggable and a custom placeholder label', async () => {
    const wrapper = mountImage({
      fit: 'contain',
      imgClass: 'zoom-on-hover',
      loading: 'eager',
      draggable: false,
      placeholderLabel: 'Preview unavailable',
    });
    const img = wrapper.get('img');
    expect(img.classes()).toEqual(
      expect.arrayContaining(['safe-image__img--contain', 'zoom-on-hover']),
    );
    expect(img.attributes('loading')).toBe('eager');
    expect(img.attributes('draggable')).toBe('false');

    await img.trigger('error');
    expect(wrapper.get('[data-testid="image-placeholder"]').attributes('aria-label')).toBe(
      'Preview unavailable',
    );
  });
});
