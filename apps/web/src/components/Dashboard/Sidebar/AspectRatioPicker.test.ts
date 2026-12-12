import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AspectRatioPicker from '@/components/Dashboard/Sidebar/AspectRatioPicker.vue';
import { ASPECT_RATIOS } from '@/utils/constants';

function mountPicker(options = ASPECT_RATIOS.slice(0, 4)) {
  return mount(AspectRatioPicker, {
    props: { options, modelValue: ASPECT_RATIOS[0] },
    attachTo: document.body,
    global: { stubs: { ChevronCaret: true } },
  });
}

describe('AspectRatioPicker', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the current ratio on the trigger row', () => {
    const wrapper = mountPicker();

    expect(wrapper.find('[data-testid="aspect-ratio-picker"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="aspect-trigger-value"]').text()).toBe('1:1');
    wrapper.unmount();
  });

  it('lists only the given options, ordered portrait, square, landscape', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');

    const titles = Array.from(document.body.querySelectorAll('[role="option"]')).map((el) =>
      el.getAttribute('data-testid'),
    );
    expect(titles).toHaveLength(4);
    expect(titles.indexOf('aspect-1:1')).toBeGreaterThan(titles.indexOf('aspect-2:3'));
    expect(titles.indexOf('aspect-3:2')).toBeGreaterThan(titles.indexOf('aspect-1:1'));
    wrapper.unmount();
  });

  it('emits update:modelValue and closes when a chip is clicked', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');

    (document.body.querySelector('[data-testid="aspect-2:3"]') as HTMLElement).click();
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([
      expect.objectContaining({ title: '2:3' }),
    ]);
    expect(document.body.querySelector('[data-testid="aspect-panel"]')).toBeNull();
    wrapper.unmount();
  });

  it('puts auto last and orders portrait tall-to-square then landscape square-to-wide', async () => {
    const options = ['auto', '16:9', '3:2', '1:1', '9:16', '2:3'].map((title) =>
      title === 'auto'
        ? { ...ASPECT_RATIOS[0]!, title: 'auto', name: 'Auto' }
        : ASPECT_RATIOS.find((r) => r.title === title)!,
    );
    const wrapper = mountPicker(options);
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');

    const order = Array.from(document.body.querySelectorAll('[role="option"]')).map((el) =>
      el.getAttribute('data-testid'),
    );
    expect(order).toEqual([
      'aspect-9:16',
      'aspect-2:3',
      'aspect-1:1',
      'aspect-3:2',
      'aspect-16:9',
      'aspect-auto',
    ]);
    expect(document.body.querySelector('[data-testid="aspect-auto"]')?.textContent?.trim()).toBe(
      'Auto',
    );
    wrapper.unmount();
  });

  it('marks the committed ratio as selected', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');

    const selected = document.body.querySelectorAll('[role="option"][aria-selected="true"]');
    expect(selected).toHaveLength(1);
    expect(selected[0]?.getAttribute('data-testid')).toBe('aspect-1:1');
    wrapper.unmount();
  });

  it('previews a hovered chip without emitting, and returns to the committed ratio on leave', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');
    const chip = document.body.querySelector('[data-testid="aspect-2:3"]') as HTMLElement;
    const label = () =>
      document.body.querySelector('[data-testid="aspect-preview-label"]')?.textContent;

    const enter = new Event('pointerenter');
    Object.assign(enter, { pointerType: 'mouse' });
    chip.dispatchEvent(enter);
    await wrapper.vm.$nextTick();
    expect(label()).toContain('2:3');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();

    document.body.querySelector('[role="listbox"]')?.dispatchEvent(new Event('pointerleave'));
    await wrapper.vm.$nextTick();
    expect(label()).toContain('Square');
    wrapper.unmount();
  });

  it('ignores touch pointer enters so taps only commit', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');
    const enter = new Event('pointerenter');
    Object.assign(enter, { pointerType: 'touch' });
    document.body.querySelector('[data-testid="aspect-2:3"]')?.dispatchEvent(enter);
    await wrapper.vm.$nextTick();

    expect(
      document.body.querySelector('[data-testid="aspect-preview-label"]')?.textContent,
    ).toContain('Square');
    wrapper.unmount();
  });

  it('previews a focused chip and restores when focus leaves the list', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');
    const chip = document.body.querySelector('[data-testid="aspect-2:3"]') as HTMLElement;
    const list = document.body.querySelector('[role="listbox"]') as HTMLElement;

    chip.focus();
    await wrapper.vm.$nextTick();
    expect(
      document.body.querySelector('[data-testid="aspect-preview-label"]')?.textContent,
    ).toContain('2:3');

    list.dispatchEvent(new FocusEvent('focusout', { relatedTarget: document.body }));
    await wrapper.vm.$nextTick();
    expect(
      document.body.querySelector('[data-testid="aspect-preview-label"]')?.textContent,
    ).toContain('Square');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    wrapper.unmount();
  });

  it('keeps the preview when focus moves between chips inside the list', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');
    const first = document.body.querySelector('[data-testid="aspect-2:3"]') as HTMLElement;
    const second = document.body.querySelector('[data-testid="aspect-3:2"]') as HTMLElement;
    first.focus();
    await wrapper.vm.$nextTick();

    first.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: second }));
    await wrapper.vm.$nextTick();

    expect(
      document.body.querySelector('[data-testid="aspect-preview-label"]')?.textContent,
    ).toContain('2:3');
    wrapper.unmount();
  });

  it('moves focus with ArrowRight and ArrowLeft, wrapping at the ends', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');
    const chips = Array.from(document.body.querySelectorAll<HTMLElement>('[role="option"]'));
    const list = document.body.querySelector('[role="listbox"]') as HTMLElement;
    const press = (key: string) =>
      chips[0] && list.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

    chips[0]!.focus();
    press('ArrowLeft');
    expect(document.activeElement).toBe(chips[chips.length - 1]);
    press('ArrowRight');
    expect(document.activeElement).toBe(chips[0]);
    press('ArrowRight');
    expect(document.activeElement).toBe(chips[1]);
    wrapper.unmount();
  });

  it('ignores other keys inside the list', async () => {
    const wrapper = mountPicker();
    await wrapper.get('[data-testid="aspect-trigger"]').trigger('click');
    const chip = document.body.querySelector('[role="option"]') as HTMLElement;
    chip.focus();

    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    chip.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(chip);
    wrapper.unmount();
  });

  it('closes on Escape without emitting and refocuses the trigger', async () => {
    // Vue skips a bubbled keydown handler attached in the same millisecond as the event, so the
    // clock is faked and moved past the panel's attach time to make the dispatch deterministic.
    vi.useFakeTimers({ toFake: ['Date'] });
    const wrapper = mountPicker();
    const trigger = wrapper.get('[data-testid="aspect-trigger"]');
    await trigger.trigger('click');
    const chip = document.body.querySelector('[data-testid="aspect-2:3"]') as HTMLElement;
    chip.focus();
    vi.setSystemTime(Date.now() + 10);

    chip.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wrapper.vm.$nextTick();

    expect(document.body.querySelector('[data-testid="aspect-panel"]')).toBeNull();
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    expect(document.activeElement).toBe(trigger.element);
    wrapper.unmount();
  });

  it('shows a dashed trigger icon and a plain one by ratio', async () => {
    const wrapper = mount(AspectRatioPicker, {
      props: {
        options: ASPECT_RATIOS.slice(0, 2),
        modelValue: { ...ASPECT_RATIOS[0]!, title: 'auto', name: 'Auto' },
      },
      attachTo: document.body,
      global: { stubs: { ChevronCaret: true } },
    });
    const rect = wrapper.get('.aspect-trigger__icon rect');
    expect(rect.attributes('stroke-dasharray')).toBe('3 2');

    await wrapper.setProps({ modelValue: ASPECT_RATIOS[0] });
    expect(
      wrapper.get('.aspect-trigger__icon rect').attributes('stroke-dasharray'),
    ).toBeUndefined();
    wrapper.unmount();
  });
});
