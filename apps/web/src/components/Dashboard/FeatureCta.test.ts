import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import FeatureCta from '@/components/Dashboard/FeatureCta.vue';

const stubs = {
  'font-awesome-icon': true,
  CreditCostBadge: {
    props: ['cost'],
    template: '<span data-testid="credit-cost">{{ cost }}</span>',
  },
};

describe('FeatureCta', () => {
  it('renders label, cost, and test id', () => {
    const wrapper = mount(FeatureCta, {
      props: { label: 'Generate', cost: 4, testId: 'generate-cta' },
      global: { stubs },
    });

    expect(wrapper.get('[data-testid="generate-cta"]').text()).toContain('Generate');
    expect(wrapper.get('[data-testid="generate-cta"]').text()).toContain('4');
    expect(wrapper.get('button').attributes('disabled')).toBeUndefined();
  });

  it('shows Low credits when lowCredits is true', () => {
    const wrapper = mount(FeatureCta, {
      props: { label: 'Generate', cost: 8, testId: 'cta', lowCredits: true },
      global: { stubs },
    });

    expect(wrapper.text()).toContain('Low credits');
    expect(wrapper.get('button').attributes('title')).toBe('Needs 8 credits');
  });

  it('shows the busy label next to the spinner and hides the idle layer while loading', () => {
    const wrapper = mount(FeatureCta, {
      props: {
        label: 'Generate',
        busyLabel: 'Generating…',
        cost: 2,
        testId: 'cta',
        loading: true,
        disabled: true,
      },
      global: { stubs },
    });

    const button = wrapper.get('button');
    const busyLayer = wrapper.get('[data-testid="feature-cta-busy"]');
    const idleLayer = button.element.firstElementChild;

    expect(button.attributes('disabled')).toBeDefined();
    expect(button.attributes('aria-busy')).toBe('true');
    expect(busyLayer.text()).toBe('Generating…');
    expect(busyLayer.attributes('aria-hidden')).toBeUndefined();
    expect(busyLayer.classes()).not.toContain('tw-invisible');
    expect(idleLayer?.getAttribute('aria-hidden')).toBe('true');
    expect(idleLayer?.classList).toContain('tw-invisible');
  });

  it('keeps both layers mounted so the width never shifts', () => {
    const wrapper = mount(FeatureCta, {
      props: { label: 'Generate', cost: 2, testId: 'cta' },
      global: { stubs },
    });

    const busyLayer = wrapper.get('[data-testid="feature-cta-busy"]');
    expect(busyLayer.attributes('aria-hidden')).toBe('true');
    expect(busyLayer.classes()).toContain('tw-invisible');
    expect(wrapper.get('button').attributes('aria-busy')).toBe('false');
  });

  it('falls back to a generic busy label', () => {
    const wrapper = mount(FeatureCta, {
      props: { label: 'Colorize', cost: 2, testId: 'cta', loading: true },
      global: { stubs },
    });

    expect(wrapper.get('[data-testid="feature-cta-busy"]').text()).toBe('Working…');
  });

  it('drops a custom aria-label while loading so screen readers hear the busy label', async () => {
    const wrapper = mount(FeatureCta, {
      props: { label: 'Generate', cost: 2, testId: 'cta', ariaLabel: 'Generate image' },
      global: { stubs },
    });

    expect(wrapper.get('button').attributes('aria-label')).toBe('Generate image');
    await wrapper.setProps({ loading: true });
    expect(wrapper.get('button').attributes('aria-label')).toBeUndefined();
  });

  it('does not dim a disabled button while it is busy', () => {
    const busy = mount(FeatureCta, {
      props: { label: 'Generate', cost: 2, testId: 'cta', loading: true, disabled: true },
      global: { stubs },
    });
    const idle = mount(FeatureCta, {
      props: { label: 'Generate', cost: 2, testId: 'cta', disabled: true },
      global: { stubs },
    });

    expect(busy.get('button').classes()).not.toContain('disabled:tw-opacity-40');
    expect(idle.get('button').classes()).toContain('disabled:tw-opacity-40');
  });

  it('emits click when pressed', async () => {
    const wrapper = mount(FeatureCta, {
      props: { label: 'Colorize', cost: 2, testId: 'colorize-cta' },
      global: { stubs },
    });

    await wrapper.get('[data-testid="colorize-cta"]').trigger('click');
    expect(wrapper.emitted('click')).toHaveLength(1);
  });
});
