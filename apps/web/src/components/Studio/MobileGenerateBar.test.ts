import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import MobileGenerateBar from '@/components/Studio/MobileGenerateBar.vue';

import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

function mountBar(props: Record<string, unknown> = {}, slots: Record<string, string> = {}) {
  return mount(MobileGenerateBar, {
    props: { cost: 20, modelLabel: 'Kling 2.1', ...props },
    slots,
    global: { stubs: { ConfirmChainActionDialog: true } },
  });
}

describe('MobileGenerateBar', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useUserStore().credits = 100;
  });

  it('shows the model label and Generate with its cost, and no reason when able', () => {
    const wrapper = mountBar();

    expect(wrapper.get('[data-testid="pill-button"]').text()).toContain('Kling 2.1');
    expect(wrapper.get('[data-testid="studio-generate"]').text()).toContain('Generate');
    expect(wrapper.get('[data-testid="studio-generate"]').text()).toContain('20');
    expect(wrapper.find('[data-testid="mobile-generate-reason"]').exists()).toBe(false);
  });

  it('describes Generate with the notice until something blocks it', async () => {
    const wrapper = mountBar({ notice: 'Press Generate to render.' });
    const reason = wrapper.get('[data-testid="mobile-generate-reason"]');

    expect(reason.text()).toBe('Press Generate to render.');
    expect(wrapper.get('[data-testid="studio-generate"]').attributes('aria-describedby')).toBe(
      reason.attributes('id'),
    );

    await wrapper.setProps({ disabledReason: 'Describe the scene.' });
    expect(reason.text()).toBe('Describe the scene.');
  });

  it('emits open-model when the model pill is clicked', async () => {
    const wrapper = mountBar();

    await wrapper.get('[data-testid="pill-button"]').trigger('click');

    expect(wrapper.emitted('open-model')).toHaveLength(1);
  });

  it('emits generate when affordable', async () => {
    const wrapper = mountBar();

    await wrapper.get('[data-testid="studio-generate"]').trigger('click');

    expect(wrapper.emitted('generate')).toHaveLength(1);
  });

  it('emits generate when credits exactly equal the cost', async () => {
    useUserStore().credits = 20;
    const wrapper = mountBar();

    await wrapper.get('[data-testid="studio-generate"]').trigger('click');

    expect(wrapper.emitted('generate')).toHaveLength(1);
  });

  it('counts daily credits towards the balance, as the server does', async () => {
    useUserStore().credits = 15;
    useUserStore().dailyCredits = 5;
    const wrapper = mountBar();

    await wrapper.get('[data-testid="studio-generate"]').trigger('click');

    expect(wrapper.find('[data-testid="mobile-generate-reason"]').exists()).toBe(false);
    expect(wrapper.emitted('generate')).toHaveLength(1);
  });

  it('opens the low-credits dialog instead of generating when short', async () => {
    useUserStore().credits = 15;
    const dialog = useDialogStore();
    const wrapper = mountBar();

    const reason = wrapper.get('[data-testid="mobile-generate-reason"]');
    expect(reason.text()).toBe('You need 5 more credits.');
    expect(wrapper.get('[data-testid="studio-generate"]').attributes('aria-describedby')).toBe(
      reason.attributes('id'),
    );

    await wrapper.get('[data-testid="studio-generate"]').trigger('click');

    expect(wrapper.emitted('generate')).toBeUndefined();
    expect(dialog.showLowCreditsDialog).toBe(true);
    expect(dialog.lowCreditsShortfall).toEqual({ required: 20, available: 15 });
  });

  it('shows the disabled reason, blocks Generate and prefers it over the credit message', async () => {
    useUserStore().credits = 0;
    const wrapper = mountBar({ disabledReason: 'Write a prompt first.' });

    expect(wrapper.get('[data-testid="mobile-generate-reason"]').text()).toBe(
      'Write a prompt first.',
    );
    const button = wrapper.get('[data-testid="studio-generate"]');
    expect(button.attributes('aria-disabled')).toBe('true');

    await button.trigger('click');
    expect(wrapper.emitted('generate')).toBeUndefined();
  });

  it('reflects busy state on the Generate button', () => {
    const wrapper = mountBar({ busy: true });

    expect(wrapper.get('[data-testid="studio-generate"]').attributes('aria-busy')).toBe('true');
  });

  it('reflects the expanded model pill', () => {
    const wrapper = mountBar({ modelExpanded: true });

    expect(wrapper.get('[data-testid="pill-button"]').attributes('aria-expanded')).toBe('true');
  });

  it('renders the model-icon slot inside the pill only when provided', () => {
    const without = mountBar();
    const withIcon = mountBar({}, { 'model-icon': '<i data-testid="icon" />' });

    expect(without.find('[data-testid="icon"]').exists()).toBe(false);
    expect(withIcon.get('[data-testid="pill-button"]').find('[data-testid="icon"]').exists()).toBe(
      true,
    );
  });
});
