import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import SizeStepper from '@/components/Tools/SizeStepper.vue';

const RANGE = { min: 10, max: 20, step: 5 };

describe('SizeStepper', () => {
  it.each([
    ['down', RANGE.min],
    ['up', RANGE.max],
  ])('the %s button stays focusable at its limit and changes nothing', async (side, limit) => {
    const wrapper = mount(SizeStepper, {
      props: { ...RANGE, label: 'Size', testId: 'size', modelValue: limit },
    });
    const button = wrapper.get<HTMLButtonElement>(`[data-testid="size-${side}"]`);
    expect(button.attributes('aria-disabled')).toBe('true');
    expect(button.element.disabled).toBe(false);
    await button.trigger('click');
    expect(wrapper.get<HTMLInputElement>('[data-testid="size"]').element.value).toBe(String(limit));
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
  });
});
