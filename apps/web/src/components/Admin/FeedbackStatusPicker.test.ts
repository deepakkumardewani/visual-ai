import { FEEDBACK_STATUSES } from '@visual-ai/shared';
import type { FeedbackStatus } from '@visual-ai/shared';
import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';

import FeedbackStatusPicker from '@/components/Admin/FeedbackStatusPicker.vue';

const mountPicker = (modelValue: FeedbackStatus = 'new', disabled = false) =>
  mount(FeedbackStatusPicker, { props: { modelValue, disabled }, attachTo: document.body });

let wrapper: ReturnType<typeof mountPicker> | undefined;
afterEach(() => wrapper?.unmount());

const radios = () => wrapper!.findAll('[role="radio"]');

describe('FeedbackStatusPicker', () => {
  it('is a labelled radiogroup with one radio per status, the current one checked and tabbable', () => {
    wrapper = mountPicker('planned');
    const group = wrapper.get('[role="radiogroup"]');
    const labelId = group.attributes('aria-labelledby')!;
    expect(wrapper.get(`#${labelId}`).text()).toBe('Status');
    expect(radios()).toHaveLength(FEEDBACK_STATUSES.length);
    const checked = radios().filter((radio) => radio.attributes('aria-checked') === 'true');
    expect(checked.map((radio) => radio.text())).toEqual(['Planned']);
    expect(radios().map((radio) => radio.attributes('tabindex'))).toEqual(
      FEEDBACK_STATUSES.map((status) => (status === 'planned' ? '0' : '-1')),
    );
  });

  it('emits the clicked status', async () => {
    wrapper = mountPicker();
    await radios()[FEEDBACK_STATUSES.indexOf('done')]!.trigger('click');
    expect(wrapper.emitted('update:modelValue')).toEqual([['done']]);
  });

  it('moves focus with the arrows, wrapping, without picking', async () => {
    wrapper = mountPicker();
    const last = FEEDBACK_STATUSES.length - 1;
    await radios()[0]!.trigger('keydown', { key: 'ArrowRight' });
    expect(document.activeElement).toBe(radios()[1]!.element);
    await radios()[1]!.trigger('keydown', { key: 'ArrowUp' });
    expect(document.activeElement).toBe(radios()[0]!.element);
    await radios()[0]!.trigger('keydown', { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(radios()[last]!.element);
    await radios()[last]!.trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement).toBe(radios()[0]!.element);
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });

  it('disables every option while a save is running', () => {
    wrapper = mountPicker('new', true);
    expect(radios().every((radio) => radio.attributes('disabled') !== undefined)).toBe(true);
  });
});
