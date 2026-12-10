import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

import ProWelcomeDialog from '@/components/Dialogs/ProWelcomeDialog.vue';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';

const stubs = {
  AppModal: {
    props: ['open'],
    emits: ['close'],
    template:
      '<div v-if="open" data-testid="app-modal"><button data-testid="modal-close" @click="$emit(\'close\')" /><slot /></div>',
  },
};

describe('ProWelcomeDialog', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('does not render when closed', () => {
    const wrapper = mount(ProWelcomeDialog, { global: { stubs } });
    expect(wrapper.find('[data-testid="pro-welcome-dialog"]').exists()).toBe(false);
  });

  it('shows headline, perks, decorative particles and the renewal date', () => {
    useDialogStore().showProWelcome();
    useUserStore().periodEnd = '2027-01-15T00:00:00.000Z';
    const wrapper = mount(ProWelcomeDialog, { global: { stubs } });
    expect(wrapper.get('#pro-welcome-title').text()).toBe('Welcome to Pro');
    expect(wrapper.findAll('li').length).toBe(3);
    expect(wrapper.get('[data-testid="pro-welcome-particles"]').attributes('aria-hidden')).toBe(
      'true',
    );
    expect(wrapper.text()).toContain('Renews on');
  });

  it('omits the renewal line without a period end', () => {
    useDialogStore().showProWelcome();
    const wrapper = mount(ProWelcomeDialog, { global: { stubs } });
    expect(wrapper.text()).not.toContain('Renews on');
  });

  it('closes from the CTA', async () => {
    const store = useDialogStore();
    store.showProWelcome();
    const wrapper = mount(ProWelcomeDialog, { global: { stubs } });
    await wrapper.get('[data-testid="pro-welcome-cta"]').trigger('click');
    expect(store.showProWelcomeDialog).toBe(false);
  });

  it('opens the perks dialog from the secondary link', async () => {
    const store = useDialogStore();
    store.showProWelcome();
    const wrapper = mount(ProWelcomeDialog, { global: { stubs } });
    await wrapper.get('[data-testid="pro-welcome-perks"]').trigger('click');
    expect(store.showProWelcomeDialog).toBe(false);
    expect(store.showProPerksDialog).toBe(true);
  });
});
