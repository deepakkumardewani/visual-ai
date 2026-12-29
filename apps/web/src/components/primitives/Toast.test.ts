import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import Toast from '@/components/primitives/Toast.vue';

describe('Toast', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not render when hidden', () => {
    const wrapper = mount(Toast, {
      props: { modelValue: false, text: 'Saved' },
      attachTo: document.body,
    });
    expect(document.body.querySelector('[role="status"]')).toBeNull();
    wrapper.unmount();
  });

  it('renders status text when visible', () => {
    const wrapper = mount(Toast, {
      props: { modelValue: true, text: 'Copied to clipboard' },
      attachTo: document.body,
    });
    const toast = document.body.querySelector('[role="status"]');
    expect(toast?.textContent).toContain('Copied to clipboard');
    wrapper.unmount();
  });

  it('hides itself after the timeout', async () => {
    vi.useFakeTimers();
    const wrapper = mount(Toast, {
      props: { modelValue: false, text: 'Saved', timeout: 200 },
      attachTo: document.body,
    });
    await wrapper.setProps({ modelValue: true });
    await vi.advanceTimersByTimeAsync(200);
    await nextTick();
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false]);
    wrapper.unmount();
  });

  it('stays visible when timeout is negative', async () => {
    vi.useFakeTimers();
    const wrapper = mount(Toast, {
      props: { modelValue: true, text: 'Pinned', timeout: -1 },
      attachTo: document.body,
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(document.body.querySelector('[role="status"]')).not.toBeNull();
    wrapper.unmount();
  });

  it('leads with a check icon only for the success tone', () => {
    const neutral = mount(Toast, {
      props: { modelValue: true, text: 'Could not delete' },
      attachTo: document.body,
    });
    expect(document.body.querySelector('[role="status"] svg')).toBeNull();
    neutral.unmount();

    const success = mount(Toast, {
      props: { modelValue: true, text: 'Saved to your Library', tone: 'success' },
      attachTo: document.body,
    });
    expect(document.body.querySelector('[role="status"] svg')).not.toBeNull();
    success.unmount();
  });

  it('runs the action chip and hides', async () => {
    const wrapper = mount(Toast, {
      props: { modelValue: true, text: 'Saved to your Library', actionLabel: 'Open' },
      attachTo: document.body,
    });
    const action = document.body.querySelector<HTMLButtonElement>('[role="status"] button');
    expect(action?.textContent?.trim()).toBe('Open');
    action?.click();
    await nextTick();
    expect(wrapper.emitted('action')).toHaveLength(1);
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false]);
    wrapper.unmount();
  });
});

describe('Toast focus', () => {
  const TIMEOUT_MS = 2000;
  const outside: HTMLElement[] = [];
  let wrapper: VueWrapper | undefined;

  /** Owns `v-model` like the app does, so hiding really removes the toast. */
  function mountToast(props: Record<string, unknown> = {}) {
    wrapper = mount(Toast, {
      props: {
        modelValue: false,
        text: 'Saved to Library',
        actionLabel: 'Download',
        timeout: TIMEOUT_MS,
        'onUpdate:modelValue': (modelValue: boolean | undefined) =>
          wrapper?.setProps({ modelValue }),
        ...props,
      },
      attachTo: document.body,
    });
    return wrapper;
  }

  function addButton() {
    const button = document.body.appendChild(document.createElement('button'));
    outside.push(button);
    return button;
  }

  const toast = () => document.body.querySelector<HTMLElement>('[role="status"]');
  const action = () => toast()!.querySelector('button')!;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    wrapper?.unmount();
    outside.splice(0).forEach((el) => el.remove());
    vi.useRealTimers();
  });

  it('returns focus to where it came from when the action closes it', async () => {
    const opener = addButton();
    await mountToast().setProps({ modelValue: true });
    opener.focus();
    action().focus();
    action().click();
    await flushPromises();
    expect(toast()).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('returns focus to where it was on arrival when the previous element is gone', async () => {
    const [arrival, passing] = [addButton(), addButton()];
    arrival.focus();
    await mountToast().setProps({ modelValue: true });
    passing.focus();
    action().focus();
    passing.remove();
    action().click();
    await flushPromises();
    expect(document.activeElement).toBe(arrival);
  });

  it('leaves focus where the action sent it', async () => {
    const [opener, target] = [addButton(), addButton()];
    await mountToast({ onAction: () => target.focus() }).setProps({ modelValue: true });
    opener.focus();
    action().focus();
    action().click();
    await flushPromises();
    expect(document.activeElement).toBe(target);
  });

  it('never moves focus that is somewhere else when it hides', async () => {
    const [arrival, field] = [addButton(), addButton()];
    arrival.focus();
    await mountToast().setProps({ modelValue: true });
    field.focus();
    const refocused = vi.spyOn(arrival, 'focus');
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    expect(toast()).toBeNull();
    expect(document.activeElement).toBe(field);
    expect(refocused).not.toHaveBeenCalled();
  });

  it('stays while its action has focus, then hides after focus leaves', async () => {
    const opener = addButton();
    await mountToast().setProps({ modelValue: true });
    opener.focus();
    action().focus();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS * 3);
    expect(document.activeElement).toBe(action());
    opener.focus();
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    expect(toast()).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('stays under the pointer, then hides after the pointer leaves', async () => {
    await mountToast().setProps({ modelValue: true });
    toast()!.dispatchEvent(new Event('pointerenter'));
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS * 3);
    expect(toast()).not.toBeNull();
    toast()!.dispatchEvent(new Event('pointerleave'));
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    expect(toast()).toBeNull();
  });

  it('forgets the pointer of a toast that was closed under it', async () => {
    const toaster = mountToast();
    await toaster.setProps({ modelValue: true });
    toast()!.dispatchEvent(new Event('pointerenter'));
    action().click();
    await flushPromises();
    await toaster.setProps({ modelValue: true });
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    expect(toast()).toBeNull();
  });

  it.each([
    ['another message', 'Could not delete'],
    ['the same message', 'Saved to Library'],
  ])('returns focus and still hides when %s has no action', async (_, text) => {
    const opener = addButton();
    const toaster = mountToast();
    await toaster.setProps({ modelValue: true });
    opener.focus();
    action().focus();
    // The countdown runs out while the action holds the toast.
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS * 2);
    await toaster.setProps({ text, actionLabel: '' });
    await flushPromises();
    expect(toast()).not.toBeNull();
    expect(document.activeElement).toBe(opener);
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS);
    expect(toast()).toBeNull();
  });

  it('gives a message that replaces another its full time', async () => {
    const toaster = mountToast();
    await toaster.setProps({ modelValue: true });
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS - 1);
    await toaster.setProps({ text: 'Deleted' });
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS - 1);
    expect(toast()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(toast()).toBeNull();
  });
});
