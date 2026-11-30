import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useListKeyboardNav } from '@/composables/useListKeyboardNav';

const onStep = vi.fn();
let wrapper: ReturnType<typeof mount> | undefined;

function mountNav(template = '<div />') {
  wrapper = mount(
    {
      setup() {
        useListKeyboardNav(onStep);
        return {};
      },
      template,
    },
    { attachTo: document.body },
  );
  return wrapper;
}

function press(key: string, target: EventTarget = window, init: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

describe('useListKeyboardNav', () => {
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    onStep.mockReset();
  });

  it('steps down on j/ArrowDown and up on k/ArrowUp, claiming the key', () => {
    mountNav();
    const event = press('j');
    press('ArrowDown');
    press('k');
    press('ArrowUp');
    expect(onStep.mock.calls).toEqual([[1], [1], [-1], [-1]]);
    expect(event.defaultPrevented).toBe(true);
  });

  it('ignores other keys and modified presses', () => {
    mountNav();
    expect(press('x').defaultPrevented).toBe(false);
    press('j', window, { metaKey: true });
    press('k', window, { ctrlKey: true });
    press('ArrowDown', window, { altKey: true });
    expect(onStep).not.toHaveBeenCalled();
  });

  it('ignores keys typed into form fields', () => {
    const nav = mountNav('<div><input /><textarea /><select /></div>');
    for (const selector of ['input', 'textarea', 'select']) press('j', nav.get(selector).element);
    expect(onStep).not.toHaveBeenCalled();
  });

  it('leaves arrows to a radiogroup but still steps on j/k inside it', () => {
    const nav = mountNav('<div role="radiogroup"><button type="button" /></div>');
    const button = nav.get('button').element;
    expect(press('ArrowDown', button).defaultPrevented).toBe(false);
    press('j', button);
    expect(onStep.mock.calls).toEqual([[1]]);
  });

  it('stops listening once unmounted', () => {
    mountNav().unmount();
    wrapper = undefined;
    press('j');
    expect(onStep).not.toHaveBeenCalled();
  });
});
