import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, ref } from 'vue';

import { useEscapeToClose } from '@/composables/useEscapeToClose';

function setup(open: boolean) {
  const close = vi.fn();
  const wrapper = mount(
    defineComponent({
      setup: () => useEscapeToClose(ref(open), close),
      template: '<div />',
    }),
  );
  return { close, wrapper };
}

const press = (key: string) => {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true });
  document.body.dispatchEvent(event);
  return event;
};

describe('useEscapeToClose', () => {
  it('closes an open panel even when focus is on the body', () => {
    const { close, wrapper } = setup(true);
    expect(press('Escape').defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledOnce();
    wrapper.unmount();
  });

  it('leaves Escape to others while closed, for other keys and after unmount', () => {
    const closed = setup(false);
    expect(press('Escape').defaultPrevented).toBe(false);
    expect(closed.close).not.toHaveBeenCalled();
    closed.wrapper.unmount();

    const open = setup(true);
    press('Enter');
    open.wrapper.unmount();
    press('Escape');
    expect(open.close).not.toHaveBeenCalled();
  });
});
