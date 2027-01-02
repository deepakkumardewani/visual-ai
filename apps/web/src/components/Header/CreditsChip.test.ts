import { PLAN } from '@visual-ai/shared';
import { createPinia, setActivePinia } from 'pinia';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

const isWideRef = vi.hoisted(() => ({ value: true }));

vi.mock('vue-clerk', () => ({
  useUser: () => ({ user: ref(null) }),
}));

vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>();
  return {
    ...actual,
    useMediaQuery: () => isWideRef,
  };
});

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import CreditsChip from '@/components/Header/CreditsChip.vue';
import { useUserStore } from '@/stores/user';

describe('CreditsChip', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    isWideRef.value = true;
  });

  it('renders live credit count in a compact pill', () => {
    const pinia = createPinia();
    setActivePinia(pinia);
    const userStore = useUserStore();
    userStore.credits = 42;

    const wrapper = mount(CreditsChip, {
      global: {
        plugins: [pinia],
        stubs: {
          AnimatedCounter: {
            props: ['number'],
            template: '<span data-testid="credit-count">{{ number }}</span>',
          },
          'font-awesome-icon': true,
        },
      },
    });

    expect(wrapper.find('[data-testid="credits-chip"]').exists()).toBe(true);
    expect(wrapper.get('[data-testid="credit-count"]').text()).toBe('42');
    expect(wrapper.get('[data-testid="credits-chip"]').classes().join(' ')).toContain(
      'tw-rounded-full',
    );
  });

  it('meets 44px minimum touch target', () => {
    const wrapper = mount(CreditsChip, {
      global: {
        stubs: {
          AnimatedCounter: true,
          'font-awesome-icon': true,
        },
      },
    });

    expect(wrapper.get('[data-testid="credits-chip"]').classes().join(' ')).toContain(
      'tw-min-h-11',
    );
  });

  it('closes on Escape and returns focus to the chip', async () => {
    isWideRef.value = false;
    const wrapper = mount(CreditsChip, {
      attachTo: document.body,
      global: { stubs: { AnimatedCounter: true, 'font-awesome-icon': true } },
    });
    const chip = wrapper.get('[data-testid="credits-chip"]');
    await chip.trigger('click');
    expect(wrapper.find('[data-testid="credits-chip-menu"]').exists()).toBe(true);

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wrapper.vm.$nextTick();

    expect(wrapper.find('[data-testid="credits-chip-menu"]').exists()).toBe(false);
    expect(document.activeElement).toBe(chip.element);
    wrapper.unmount();
  });

  it('opens credits menu on click for mobile', async () => {
    isWideRef.value = false;

    const wrapper = mount(CreditsChip, {
      global: {
        stubs: {
          AnimatedCounter: {
            props: ['number'],
            template: '<span>{{ number }}</span>',
          },
          'font-awesome-icon': true,
        },
      },
    });

    expect(wrapper.find('[data-testid="credits-chip-menu"]').exists()).toBe(false);
    await wrapper.get('[data-testid="credits-chip"]').trigger('click');
    expect(wrapper.find('[data-testid="credits-chip-menu"]').exists()).toBe(true);
  });

  it('marks a low balance and opens buy credits from the menu', async () => {
    const userStore = useUserStore();
    userStore.credits = 1;
    userStore.dailyCredits = 1;
    const { useDialogStore } = await import('@/stores/dialog');
    const dialogStore = useDialogStore();

    const wrapper = mount(CreditsChip, {
      global: {
        stubs: {
          AnimatedCounter: { props: ['number', 'animate'], template: '<span>{{ number }}</span>' },
          'font-awesome-icon': true,
        },
      },
    });

    expect(wrapper.get('[data-testid="credits-chip"]').classes().join(' ')).toContain(
      'credits-chip__trigger--low',
    );
    await wrapper.get('[data-testid="credits-chip"]').trigger('click');
    await wrapper.find('.credits-chip__cta').trigger('click');
    expect(dialogStore.showBuyCreditsDialog).toBe(true);
    expect(wrapper.find('[data-testid="credits-chip-menu"]').exists()).toBe(false);
  });

  it('does not mark a zero balance as low', () => {
    const userStore = useUserStore();
    userStore.credits = 0;
    userStore.dailyCredits = 0;
    const wrapper = mount(CreditsChip, {
      global: { stubs: { AnimatedCounter: true, 'font-awesome-icon': true } },
    });
    expect(wrapper.get('[data-testid="credits-chip"]').classes().join(' ')).not.toContain(
      'credits-chip__trigger--low',
    );
  });
  describe('upgrade entry', () => {
    const mountChip = (attachTo?: HTMLElement) =>
      mount(CreditsChip, {
        attachTo,
        global: {
          stubs: {
            AnimatedCounter: true,
            'font-awesome-icon': true,
          },
        },
      });

    it('renders neither the upgrade pill nor a Pro badge for a ready Free user', () => {
      const userStore = useUserStore();
      userStore.isReady = true;
      userStore.plan = PLAN.FREE;

      const wrapper = mountChip();

      expect(wrapper.find('[data-testid="upgrade-button"]').exists()).toBe(false);
    });

    it('shows no pill and no Pro badge for a ready Pro user', () => {
      const userStore = useUserStore();
      userStore.isReady = true;
      userStore.plan = PLAN.PRO;

      const wrapper = mountChip();

      expect(wrapper.text()).not.toMatch(/pro/i);
      const icons = wrapper.findAll('font-awesome-icon-stub').map((i) => i.attributes('icon'));
      expect(icons.length).toBeGreaterThan(0);
      expect(icons.join(' ')).not.toMatch(/crown/i);
      expect(wrapper.find('[data-testid="upgrade-button"]').exists()).toBe(false);
    });

    it.each([false, true])('hides both while loading (isPro=%s)', (isPro) => {
      const userStore = useUserStore();
      userStore.isReady = false;
      userStore.plan = isPro ? PLAN.PRO : PLAN.FREE;

      const wrapper = mountChip();

      expect(wrapper.find('[data-testid="upgrade-button"]').exists()).toBe(false);
    });

    it('closes the open menu when clicking outside', async () => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const wrapper = mountChip(host);

      await wrapper.get('[data-testid="credits-chip"]').trigger('click');
      expect(wrapper.find('[data-testid="credits-chip-menu"]').exists()).toBe(true);

      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await wrapper.vm.$nextTick();

      expect(wrapper.find('[data-testid="credits-chip-menu"]').exists()).toBe(false);
      wrapper.unmount();
      host.remove();
    });
  });
});
