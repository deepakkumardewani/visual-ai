import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';

import ConfirmChainActionDialog from '@/components/Dialogs/ConfirmChainActionDialog.vue';
import { useDialogStore } from '@/stores/dialog';
import { useUserStore } from '@/stores/user';
import { CHAIN_CONFIRM_SKIP_UNDER, readChainConfirmSkip } from '@/utils/chainConfirmSkip';

const modalStubs = {
  AppModal: {
    props: ['open'],
    emits: ['close'],
    template:
      '<div v-if="open" data-testid="app-modal"><slot name="title" /><slot /><slot name="actions" /></div>',
  },
  'font-awesome-icon': true,
};

let pinia: Pinia;

function mountDialog(props: Record<string, unknown> = {}) {
  return mount(ConfirmChainActionDialog, {
    props: { open: true, actionName: 'Upscale', creditCost: 8, ...props },
    global: { plugins: [pinia], stubs: modalStubs },
  });
}

describe('ConfirmChainActionDialog', () => {
  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
    localStorage.clear();
    const user = useUserStore();
    user.credits = 656;
    user.userId = 'user_1';
    const dialog = useDialogStore();
    dialog.chainAction = 'upscale';
    dialog.chainActionSourceUrl = 'https://cdn.example/source.png';
    dialog.chainActionDescription = 'Sharpens and enlarges the image 2×.';
  });

  it('confirms a Generate with its own copy, not the last chain action', () => {
    const wrapper = mountDialog({ actionName: 'Generate', creditCost: 154, forGenerate: true });

    expect(wrapper.get('[data-testid="chain-confirm-cta"]').text()).toBe('Generate');
    expect(wrapper.text()).not.toContain('Sharpens');
    expect(wrapper.find('[data-testid="chain-confirm-thumb"]').exists()).toBe(false);
  });

  it('shows the source, what the action does and the credits it leaves', () => {
    const wrapper = mountDialog();
    expect(wrapper.get('[data-testid="chain-confirm-thumb"]').attributes('src')).toBe(
      'https://cdn.example/source.png',
    );
    expect(wrapper.text()).toContain('Sharpens and enlarges the image 2×.');
    expect(wrapper.get('[data-testid="chain-confirm-cost"]').text()).toMatch(
      /8 credits\s*·\s*648 left/,
    );
    expect(wrapper.get('[data-testid="chain-confirm-cta"]').text()).toBe('Upscale');
  });

  it('uses a verb CTA per action and a default description', () => {
    const dialog = useDialogStore();
    dialog.chainAction = 'more-like-this';
    dialog.chainActionDescription = '';
    const wrapper = mountDialog({ actionName: 'More like this' });
    expect(wrapper.get('[data-testid="chain-confirm-cta"]').text()).toBe('Create variations');
    expect(wrapper.text()).toContain('same prompt and model');
  });

  it('shows extra copy when provided', () => {
    const wrapper = mountDialog({ extraCopy: 'This image already looks colored.' });
    expect(wrapper.text()).toContain('This image already looks colored.');
  });

  it('does not render when closed', () => {
    const wrapper = mountDialog({ open: false });
    expect(wrapper.find('[data-testid="app-modal"]').exists()).toBe(false);
  });

  it('emits close on cancel and confirm on the CTA without saving the opt-out', async () => {
    const wrapper = mountDialog();
    await wrapper.get('button.modal-btn--ghost').trigger('click');
    await wrapper.get('[data-testid="chain-confirm-cta"]').trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
    expect(wrapper.emitted('confirm')).toHaveLength(1);
    expect(readChainConfirmSkip('user_1')).toBe(false);
  });

  it('remembers "don\'t ask again" for this user when confirmed', async () => {
    const wrapper = mountDialog();
    expect(wrapper.text()).toContain(
      `Don't ask again for actions under ${CHAIN_CONFIRM_SKIP_UNDER} credits`,
    );
    await wrapper.get('[data-testid="chain-confirm-skip"]').setValue(true);
    await wrapper.get('[data-testid="chain-confirm-cta"]').trigger('click');
    expect(readChainConfirmSkip('user_1')).toBe(true);
    expect(readChainConfirmSkip('someone_else')).toBe(false);
  });

  it('hides the opt-out for actions at or above the threshold', () => {
    const wrapper = mountDialog({ creditCost: CHAIN_CONFIRM_SKIP_UNDER });
    expect(wrapper.find('[data-testid="chain-confirm-skip"]').exists()).toBe(false);
  });

  it('offers "Get credits" instead of the action when credits are short', async () => {
    useUserStore().credits = 3;
    const dialog = useDialogStore();
    const pending = dialog.confirmChainAction({ action: 'upscale', creditCost: 8 });
    const wrapper = mountDialog();

    expect(wrapper.get('[data-testid="chain-confirm-cost"]').text()).toMatch(
      /8 credits\s*·\s*you have 3/,
    );
    expect(wrapper.text()).toContain('You need 5 more credits to continue.');
    expect(wrapper.find('[data-testid="chain-confirm-cta"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="chain-confirm-skip"]').exists()).toBe(false);

    await wrapper.get('[data-testid="chain-confirm-get-credits"]').trigger('click');
    await expect(pending).resolves.toBe(false);
    expect(dialog.showChainActionDialog).toBe(false);
    expect(dialog.showBuyCreditsDialog).toBe(true);
  });
});
