import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import FeedbackDetailPanel from '@/components/Admin/FeedbackDetailPanel.vue';
import type { AdminFeedbackItem } from '@/types/feedback';

const item = {
  id: 'a',
  type: 'rating',
  rating: 5,
  status: 'new',
  adminNote: '',
  message: 'Love it',
  testimonialConsent: true,
  displayName: 'Sam',
  email: 'sam@example.com',
  createdAt: '2026-01-10T10:00:00.000Z',
  context: {},
} as unknown as AdminFeedbackItem;

const mountPanel = (props: Record<string, unknown> = {}) =>
  mount(FeedbackDetailPanel, {
    props: { item, saving: null, saveError: '', failedSaves: 0, saved: null, ...props },
    global: { stubs: { 'font-awesome-icon': true } },
  });

describe('FeedbackDetailPanel', () => {
  const STATUS = '[data-testid="feedback-status"]';
  const radio = (wrapper: ReturnType<typeof mountPanel>, label: string) =>
    wrapper.findAll(`${STATUS} [role="radio"]`).find((button) => button.text() === label)!;
  const checkedLabel = (wrapper: ReturnType<typeof mountPanel>) =>
    wrapper.get(`${STATUS} [aria-checked="true"]`).text();

  it('disables the status picker while any save is in flight', () => {
    const busy = mountPanel({ saving: 'note' }).findAll(`${STATUS} [role="radio"]`);
    expect(busy.every((button) => button.attributes('disabled') !== undefined)).toBe(true);
    const idle = mountPanel().findAll(`${STATUS} [role="radio"]`);
    expect(idle.some((button) => button.attributes('disabled') !== undefined)).toBe(false);
  });

  it('puts the status picker back to the stored value after a failed save', async () => {
    const wrapper = mountPanel();
    expect(checkedLabel(wrapper)).toBe('New');
    await radio(wrapper, 'Done').trigger('click');
    expect(wrapper.emitted('update-status')?.[0]).toEqual(['done']);
    expect(checkedLabel(wrapper)).toBe('Done');
    await wrapper.setProps({ failedSaves: 1 });
    expect(checkedLabel(wrapper)).toBe('New');
  });

  it('follows the stored status when a save lands', async () => {
    const wrapper = mountPanel();
    await wrapper.setProps({ item: { ...item, status: 'planned' } });
    expect(checkedLabel(wrapper)).toBe('Planned');
  });

  it('links the email as mailto', () => {
    expect(mountPanel().get('a[href^="mailto:"]').attributes('href')).toBe(
      'mailto:sam@example.com',
    );
  });

  it('says so when the feedback has no written message', () => {
    const wrapper = mountPanel({ item: { ...item, message: '', testimonialConsent: false } });
    expect(wrapper.text()).toContain('Rating only, no written message.');
  });

  it('shows the rating scale from the shared maximum and a Saved confirmation', async () => {
    const wrapper = mountPanel({ saved: 'note' });
    expect(wrapper.text()).toMatch(/Rated\s*5\s*of\s*5/);
    expect(wrapper.text()).toContain('Saved');
  });

  it('tells the admin when copying the testimonial fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    const wrapper = mountPanel();
    await wrapper.get('button:not(.lg\\:tw-hidden)[class*="border-gold"]').trigger('click');
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="copy-status"]').text()).toContain("Couldn't copy"),
    );
  });
});
