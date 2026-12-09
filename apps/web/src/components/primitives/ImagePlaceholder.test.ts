import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import ImagePlaceholder from '@/components/primitives/ImagePlaceholder.vue';

describe('ImagePlaceholder', () => {
  it('announces itself as an unavailable image with a visible label', () => {
    const wrapper = mount(ImagePlaceholder);
    const root = wrapper.get('[data-testid="image-placeholder"]');

    expect(root.attributes('role')).toBe('img');
    expect(root.attributes('aria-label')).toBe('Image unavailable');
    expect(wrapper.text()).toContain('Image unavailable');
  });

  it('uses a custom label for both the accessible name and the visible text', () => {
    const wrapper = mount(ImagePlaceholder, { props: { label: 'Removed by creator' } });

    expect(wrapper.get('[data-testid="image-placeholder"]').attributes('aria-label')).toBe(
      'Removed by creator',
    );
    expect(wrapper.text()).toContain('Removed by creator');
  });

  it('hides the decorative mat from assistive tech so the label is not read twice', () => {
    const wrapper = mount(ImagePlaceholder);
    expect(wrapper.get('.image-placeholder__mat').attributes('aria-hidden')).toBe('true');
  });
});
