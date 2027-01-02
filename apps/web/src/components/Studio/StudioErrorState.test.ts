import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import StudioErrorState from '@/components/Studio/StudioErrorState.vue';

describe('StudioErrorState', () => {
  it('says what happened and that no credits were used, as an alert', () => {
    const wrapper = mount(StudioErrorState, { props: { message: 'Generation failed.' } });

    expect(wrapper.attributes('role')).toBe('alert');
    expect(wrapper.text()).toContain('Generation failed.');
    expect(wrapper.text()).toContain('No credits were used.');
  });

  it('offers exactly one action with the default label', () => {
    const wrapper = mount(StudioErrorState, { props: { message: 'Failed.' } });

    expect(wrapper.findAll('button')).toHaveLength(1);
    expect(wrapper.get('button').text()).toBe('Try again');
  });

  it('uses a custom action label and emits action on click', async () => {
    const wrapper = mount(StudioErrorState, {
      props: { message: 'Failed.', actionLabel: 'Edit prompt' },
    });

    await wrapper.get('[data-testid="studio-error-action"]').trigger('click');

    expect(wrapper.get('button').text()).toBe('Edit prompt');
    expect(wrapper.emitted('action')).toHaveLength(1);
  });

  it('shows the no-charge sentence once when the message already carries it', () => {
    const wrapper = mount(StudioErrorState, {
      props: { message: 'Moderated. No credits were used.' },
    });

    expect(wrapper.text().split('No credits were used.')).toHaveLength(2);
  });

  it('omits the no-charge line when the failure was charged', () => {
    const wrapper = mount(StudioErrorState, { props: { message: 'Failed.', noCharge: false } });

    expect(wrapper.text()).not.toContain('No credits were used.');
  });

  it('shows the default heading', () => {
    const wrapper = mount(StudioErrorState, { props: { message: 'Failed.' } });

    expect(wrapper.get('h3').text()).toBe('That one didn’t finish.');
  });

  it('shows a custom heading', () => {
    const wrapper = mount(StudioErrorState, {
      props: { message: 'Failed.', heading: 'Upload failed.' },
    });

    expect(wrapper.get('h3').text()).toBe('Upload failed.');
  });

  it('emits secondary, not action, from the second step', async () => {
    const wrapper = mount(StudioErrorState, {
      props: { message: 'Failed.', secondaryLabel: 'Edit prompt' },
    });
    const secondary = wrapper.get('[data-testid="studio-error-secondary"]');

    await secondary.trigger('click');

    expect(secondary.text()).toBe('Edit prompt');
    expect(wrapper.emitted('secondary')).toHaveLength(1);
    expect(wrapper.emitted('action')).toBeUndefined();
  });

  it('offers only the second step when the action label is empty', () => {
    const wrapper = mount(StudioErrorState, {
      props: { message: 'Failed.', actionLabel: '', secondaryLabel: 'Edit prompt' },
    });

    expect(wrapper.findAll('button').map((b) => b.text())).toEqual(['Edit prompt']);
  });

  it('keeps the message and offers no button when there is no next step', () => {
    const wrapper = mount(StudioErrorState, { props: { message: 'Failed.', actionLabel: '' } });

    expect(wrapper.text()).toContain('Failed.');
    expect(wrapper.findAll('button')).toHaveLength(0);
  });

  it.each([
    ['Try again', true],
    ['Dismiss', false],
  ])('labels the action "%s" with a retry icon: %s', (actionLabel, hasIcon) => {
    const wrapper = mount(StudioErrorState, { props: { message: 'Failed.', actionLabel } });

    expect(wrapper.get('[data-testid="studio-error-action"]').find('svg').exists()).toBe(hasIcon);
  });
});
