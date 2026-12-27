import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import DraftToggle from '@/components/Video/DraftToggle.vue';

function mountToggle(saving: number, modelValue = false) {
  return mount(DraftToggle, {
    props: {
      saving,
      modelValue,
      'onUpdate:modelValue': (value: boolean) => wrapperUpdates.push(value),
    },
  });
}
const wrapperUpdates: boolean[] = [];

describe('DraftToggle', () => {
  it('shows the credit saving beside the label', () => {
    const wrapper = mountToggle(12);
    expect(wrapper.get('[data-testid="draft-saving"]').text()).toBe('Saves 12 credits');
    expect(wrapper.text()).toContain('Try cheap first');
  });

  it('uses the singular for a one credit saving', () => {
    expect(mountToggle(1).get('[data-testid="draft-saving"]').text()).toContain('Saves 1 credit');
    expect(mountToggle(1).get('[data-testid="draft-saving"]').text()).not.toContain('credits');
  });

  it('is an accessible switch described by its saving text', () => {
    const wrapper = mountToggle(5);
    const input = wrapper.get('input');
    expect(input.attributes('role')).toBe('switch');
    expect(input.attributes('aria-label')).toBe('Try cheap first');
    const hint = wrapper.get(`[id="${input.attributes('aria-describedby')}"]`);
    expect(hint.text()).toContain('Saves 5 credits');
  });

  it('reflects the model value and emits when toggled', async () => {
    wrapperUpdates.length = 0;
    const wrapper = mountToggle(5, true);
    const input = wrapper.get('input');
    expect((input.element as HTMLInputElement).checked).toBe(true);
    await input.setValue(false);
    expect(wrapperUpdates).toEqual([false]);
  });

  it('hides the saving when a draft saves nothing', () => {
    const wrapper = mountToggle(0);
    expect(wrapper.find('[data-testid="draft-saving"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Try cheap first');
  });

  it('names the draft resolution in the hint', () => {
    const wrapper = mount(DraftToggle, {
      props: { saving: 5, resolution: '480p', modelValue: false },
    });
    expect(wrapper.text()).toContain('A quick 480p draft to check motion before the full render');
  });

  it('emits true when switched on', async () => {
    wrapperUpdates.length = 0;
    await mountToggle(5).get('input').setValue(true);
    expect(wrapperUpdates).toEqual([true]);
  });
});
