import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import PillButton from '@/components/Studio/PillButton.vue';

describe('PillButton', () => {
  it('shows the label and names the pill for assistive tech', () => {
    const wrapper = mount(PillButton, { props: { name: 'Duration', label: '2:00' } });
    const button = wrapper.get('[data-testid="pill-button"]');

    expect(button.text()).toBe('2:00');
    expect(button.attributes('aria-label')).toBe('Duration: 2:00');
    expect(button.attributes('aria-haspopup')).toBe('dialog');
    expect(button.attributes('type')).toBe('button');
  });

  it('reads "Auto <label>" with Auto as its own span when auto', () => {
    const wrapper = mount(PillButton, { props: { name: 'Duration', label: 'length', auto: true } });
    const button = wrapper.get('[data-testid="pill-button"]');

    expect(button.attributes('aria-label')).toBe('Duration: Auto length');
    expect(button.text()).toBe('Autolength');
    expect(button.findAll('span').some((s) => s.text() === 'Auto')).toBe(true);
  });

  it('omits the Auto span when not auto', () => {
    const wrapper = mount(PillButton, { props: { name: 'Duration', label: '2:00' } });

    expect(wrapper.findAll('span').some((s) => s.text() === 'Auto')).toBe(false);
  });

  it('reflects the expanded state in aria-expanded', async () => {
    const wrapper = mount(PillButton, { props: { name: 'Duration', label: '2:00' } });
    expect(wrapper.get('button').attributes('aria-expanded')).toBe('false');

    await wrapper.setProps({ expanded: true });

    expect(wrapper.get('button').attributes('aria-expanded')).toBe('true');
  });

  it('renders the icon slot hidden from assistive tech, and no wrapper without it', () => {
    const without = mount(PillButton, { props: { name: 'Duration', label: '2:00' } });
    expect(without.find('[aria-hidden="true"]:not(svg)').exists()).toBe(false);

    const withIcon = mount(PillButton, {
      props: { name: 'Duration', label: '2:00' },
      slots: { icon: '<i data-testid="icon" />' },
    });
    const icon = withIcon.get('[data-testid="icon"]');
    expect(icon.element.parentElement?.getAttribute('aria-hidden')).toBe('true');
  });

  it('forwards attrs such as click handlers and aria-controls when enabled', async () => {
    const onClick = vi.fn();
    const wrapper = mount(PillButton, {
      props: { name: 'Duration', label: '2:00' },
      attrs: { onClick, 'aria-controls': 'panel-1' },
    });

    await wrapper.get('button').trigger('click');

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(wrapper.get('button').attributes('aria-controls')).toBe('panel-1');
    expect(wrapper.get('button').attributes('aria-disabled')).toBeUndefined();
    expect(wrapper.get('button').attributes('title')).toBeUndefined();
  });

  it('drops click and keydown handlers but stays focusable when disabled, exposing the reason', async () => {
    const onClick = vi.fn();
    const onKeydown = vi.fn();
    const wrapper = mount(PillButton, {
      props: { name: 'Duration', label: '2:00', disabledReason: 'Pick a model first' },
      attrs: { onClick, onKeydown, 'aria-controls': 'panel-1' },
      attachTo: document.body,
    });
    const button = wrapper.get('button');

    await button.trigger('click');
    await button.trigger('keydown', { key: 'Enter' });

    expect(onClick).not.toHaveBeenCalled();
    expect(onKeydown).not.toHaveBeenCalled();
    expect(button.attributes('aria-disabled')).toBe('true');
    expect(button.attributes('title')).toBe('Pick a model first');
    expect(button.attributes('disabled')).toBeUndefined();
    expect(button.attributes('aria-controls')).toBe('panel-1');
    (button.element as HTMLButtonElement).focus();
    expect(document.activeElement).toBe(button.element);
    wrapper.unmount();
  });
});
