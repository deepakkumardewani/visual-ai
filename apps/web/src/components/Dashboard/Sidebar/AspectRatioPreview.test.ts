import { mount } from '@vue/test-utils';
import { gsap } from 'gsap';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed } from 'vue';

import AspectRatioPreview from '@/components/Dashboard/Sidebar/AspectRatioPreview.vue';

const reduced = vi.hoisted(() => ({ value: false }));

vi.mock('@/composables/useReducedMotion', () => ({
  useReducedMotion: () => computed(() => reduced.value),
}));

function mountPreview(title = '1:1', name = 'Square') {
  return mount(AspectRatioPreview, { props: { title, name }, attachTo: document.body });
}

function frameAttrs(wrapper: ReturnType<typeof mountPreview>) {
  const el = wrapper.get('[data-testid="aspect-preview-frame"]').element;
  return {
    width: Number(el.getAttribute('width')),
    height: Number(el.getAttribute('height')),
  };
}

afterEach(() => {
  reduced.value = false;
  vi.restoreAllMocks();
});

describe('AspectRatioPreview', () => {
  it('renders the name and ratio label and an accessible stage', () => {
    const wrapper = mountPreview('16:9', 'Widescreen');

    expect(wrapper.get('[data-testid="aspect-preview-label"]').text()).toBe('Widescreen16:9');
    expect(wrapper.get('svg').attributes('aria-label')).toBe('Widescreen 16:9 preview');
    wrapper.unmount();
  });

  it('frames a landscape ratio wider than tall', () => {
    const wrapper = mountPreview('16:9', 'Widescreen');
    const { width, height } = frameAttrs(wrapper);

    expect(width / height).toBeCloseTo(16 / 9);
    wrapper.unmount();
  });

  it('draws auto as a dashed square and hides the ratio text', () => {
    const wrapper = mountPreview('auto', 'Auto');
    const { width, height } = frameAttrs(wrapper);

    expect(width).toBeCloseTo(height);
    expect(wrapper.get('[data-testid="aspect-preview-frame"]').classes()).toContain(
      'aspect-preview__frame--auto',
    );
    expect(wrapper.get('[data-testid="aspect-preview-label"]').text()).toBe('Auto');
    wrapper.unmount();
  });

  it('tweens the frame to the new geometry when the ratio changes', async () => {
    const to = vi.spyOn(gsap, 'to');
    const wrapper = mountPreview('1:1', 'Square');

    await wrapper.setProps({ title: '9:16', name: 'Social Story' });

    expect(to).toHaveBeenCalledTimes(1);
    const attr = (to.mock.calls[0]?.[1] as { attr: { width: number; height: number } }).attr;
    expect(attr.height / attr.width).toBeCloseTo(16 / 9);
    wrapper.unmount();
  });

  it('applies the new geometry instantly under reduced motion', async () => {
    reduced.value = true;
    const to = vi.spyOn(gsap, 'to');
    const wrapper = mountPreview('1:1', 'Square');

    await wrapper.setProps({ title: '16:9', name: 'Widescreen' });

    expect(to).not.toHaveBeenCalled();
    const { width, height } = frameAttrs(wrapper);
    expect(width / height).toBeCloseTo(16 / 9);
    wrapper.unmount();
  });

  it('kills the running tween on unmount', () => {
    const kill = vi.spyOn(gsap, 'killTweensOf');
    const wrapper = mountPreview();
    const el = wrapper.get('[data-testid="aspect-preview-frame"]').element;

    wrapper.unmount();

    expect(kill).toHaveBeenCalledWith(el);
  });
});
