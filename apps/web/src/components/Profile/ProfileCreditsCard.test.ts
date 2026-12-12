import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useUserStore } from '@/stores/user';
import ProfileCreditsCard from '@/components/Profile/ProfileCreditsCard.vue';

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn() }),
  };
});

describe('ProfileCreditsCard', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('renders a credits summary', () => {
    const wrapper = mount(ProfileCreditsCard);
    expect(wrapper.exists()).toBe(true);
    expect(wrapper.text().toLowerCase()).toMatch(/credit/);
  });

  it('labels daily and purchased credits and never says persistent', () => {
    const user = useUserStore();
    user.credits = 50;
    user.dailyCredits = 29;
    const wrapper = mount(ProfileCreditsCard);
    const text = wrapper.text();
    expect(text).toContain('Credits available');
    expect(text).toContain('Daily');
    expect(text).toContain('Purchased');
    expect(text).toContain('Never expires');
    expect(text.toLowerCase()).not.toContain('persistent');
    expect(wrapper.get('[data-testid="profile-credits-daily"]').text()).toMatch(/^29 of \d+$/);
    expect(wrapper.get('[data-testid="profile-credits-purchased"]').text()).toBe('50');
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('29');
  });

  it('never shows "N of M" with N above the allowance', () => {
    const user = useUserStore();
    user.dailyCredits = 80;
    const wrapper = mount(ProfileCreditsCard);
    expect(wrapper.get('[data-testid="profile-credits-daily"]').text()).toBe('80');
    const bar = wrapper.get('[role="progressbar"]');
    expect(Number(bar.attributes('aria-valuemax'))).toBeGreaterThanOrEqual(80);
  });
});
