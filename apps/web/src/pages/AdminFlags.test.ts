import type { AdminFlagDto } from '@visual-ai/shared';
import { RouterLinkStub, flushPromises, mount } from '@vue/test-utils';
import type { DOMWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchAdminFlags, updateAdminFlag } = vi.hoisted(() => ({
  fetchAdminFlags: vi.fn(),
  updateAdminFlag: vi.fn(),
}));

vi.mock('@/utils/adminFlagsApi', () => ({ fetchAdminFlags, updateAdminFlag }));
vi.mock('@/composables/usePageSeo', () => ({ usePageSeo: vi.fn() }));
vi.mock('vue-clerk', async () => {
  const { ref } = await import('vue');
  return { useAuth: () => ({ userId: ref('user_admin') }) };
});

import AdminFlags from '@/pages/AdminFlags.vue';

const flag = (overrides: Partial<AdminFlagDto> = {}): AdminFlagDto => ({
  key: 'song',
  label: 'Song studio',
  description: 'Songs',
  group: 'studio',
  path: '/audio/song',
  enabled: false,
  stale: false,
  updatedAt: '2026-11-01T10:00:00.000Z',
  updatedBy: null,
  ...overrides,
});

const MOUNT_OPTIONS = { global: { stubs: { RouterLink: RouterLinkStub } } };

async function mountPage() {
  const wrapper = mount(AdminFlags, MOUNT_OPTIONS);
  await flushPromises();
  return wrapper;
}

const video = (overrides: Partial<AdminFlagDto> = {}) =>
  flag({ key: 'video', label: 'Video studio', path: '/video', ...overrides });
const sketch = (overrides: Partial<AdminFlagDto> = {}) =>
  flag({ key: 'sketch', label: 'Sketch', group: 'tool', path: '/tools/sketch', ...overrides });
const staleFlag = (overrides: Partial<AdminFlagDto> = {}) =>
  flag({ key: 'old', label: 'old', group: null, path: null, stale: true, ...overrides });

const rowKeys = (section: DOMWrapper<Element>) =>
  section.findAll('[data-testid^="flag-row-"]').map((row) => row.attributes('data-testid'));

describe('AdminFlags page', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    fetchAdminFlags.mockReset();
    updateAdminFlag.mockReset();
  });

  it('shows skeleton rows while loading', () => {
    fetchAdminFlags.mockReturnValue(new Promise(() => {}));
    const wrapper = mount(AdminFlags, MOUNT_OPTIONS);
    expect(wrapper.get('[data-testid="flags-loading"]').attributes('aria-busy')).toBe('true');
  });

  it('shows an error with a working retry', async () => {
    fetchAdminFlags.mockResolvedValueOnce({ ok: false, status: 500 });
    const wrapper = await mountPage();
    expect(wrapper.get('[role="alert"]').text()).toContain('Could not load feature flags.');
    fetchAdminFlags.mockResolvedValueOnce({ ok: true, data: [flag()] });
    await wrapper.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(fetchAdminFlags).toHaveBeenCalledTimes(2);
    expect(wrapper.find('[data-testid="flag-row-song"]').exists()).toBe(true);
  });

  it('shows the rate-limited copy on 429', async () => {
    fetchAdminFlags.mockResolvedValue({ ok: false, status: 429 });
    const wrapper = await mountPage();
    expect(wrapper.get('[role="alert"]').text()).toContain('Too many requests');
  });

  it('shows the empty state when there are no flags', async () => {
    fetchAdminFlags.mockResolvedValue({ ok: true, data: [] });
    const wrapper = await mountPage();
    expect(wrapper.find('[data-testid="flags-empty"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="flags-summary"]').exists()).toBe(false);
  });

  it('lists every flag with a live summary count', async () => {
    fetchAdminFlags.mockResolvedValue({ ok: true, data: [flag({ enabled: true }), video()] });
    const wrapper = await mountPage();
    expect(wrapper.findAll('[role="switch"]')).toHaveLength(2);
    expect(wrapper.get('[data-testid="flags-summary"]').text()).toBe('1 of 2 live');
  });

  it('groups rows under Studios, Tools and Stale, in that order', async () => {
    fetchAdminFlags.mockResolvedValue({
      ok: true,
      data: [staleFlag(), sketch(), flag(), video()],
    });
    const wrapper = await mountPage();
    const sections = wrapper.findAll('section');
    expect(sections.map((section) => section.attributes('data-testid'))).toEqual([
      'flag-section-studio',
      'flag-section-tool',
      'flag-section-stale',
    ]);
    expect(sections.map((section) => section.get('h2').text())).toEqual([
      'Studios 2',
      'Tools 1',
      'Stale 1',
    ]);
    expect(rowKeys(sections[0]!)).toEqual(['flag-row-song', 'flag-row-video']);
    expect(rowKeys(sections[2]!)).toEqual(['flag-row-old']);
  });

  it('leaves stale rows out of the live count and drops empty sections', async () => {
    fetchAdminFlags.mockResolvedValue({
      ok: true,
      data: [flag({ enabled: true }), staleFlag({ enabled: true })],
    });
    const wrapper = await mountPage();
    expect(wrapper.get('[data-testid="flags-summary"]').text()).toBe('1 of 1 live');
    expect(wrapper.find('[data-testid="flag-section-tool"]').exists()).toBe(false);
  });

  it('shows the next-page-load hint only after a successful toggle', async () => {
    fetchAdminFlags.mockResolvedValue({ ok: true, data: [flag()] });
    updateAdminFlag.mockResolvedValue({
      ok: true,
      data: flag({ enabled: true, updatedBy: 'user_admin', updatedAt: new Date().toISOString() }),
    });
    const wrapper = await mountPage();
    expect(wrapper.find('[data-testid="flags-reload-hint"]').exists()).toBe(false);
    await wrapper.get('[data-testid="flag-switch-song"]').trigger('click');
    await flushPromises();
    expect(wrapper.get('[data-testid="flags-reload-hint"]').text()).toContain(
      'take effect on the next page load',
    );
    expect(wrapper.get('[data-testid="flag-switch-song"]').attributes('aria-checked')).toBe('true');
    expect(wrapper.get('[data-testid="flag-meta"] time').attributes('title')).toContain(
      'by you (user_admin)',
    );
  });

  it('rolls the switch back and shows the error when a toggle fails', async () => {
    fetchAdminFlags.mockResolvedValue({ ok: true, data: [flag()] });
    updateAdminFlag.mockResolvedValue({ ok: false, status: 500 });
    const wrapper = await mountPage();
    await wrapper.get('[data-testid="flag-switch-song"]').trigger('click');
    await flushPromises();
    expect(wrapper.get('[data-testid="flag-switch-song"]').attributes('aria-checked')).toBe(
      'false',
    );
    expect(wrapper.get('[data-testid="flag-error"]').text()).toContain('Could not update');
    expect(wrapper.find('[data-testid="flags-reload-hint"]').exists()).toBe(false);
  });
});
