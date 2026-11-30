import type { AdminFlagDto } from '@visual-ai/shared';
import { RouterLinkStub, mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import FlagRow from '@/components/Admin/FlagRow.vue';

const NOW = Date.parse('2026-11-29T12:00:00.000Z');

const flag = (overrides: Partial<AdminFlagDto> = {}): AdminFlagDto => ({
  key: 'song',
  label: 'Song studio',
  description: 'Song generation with lyrics.',
  group: 'studio',
  path: '/audio/song',
  enabled: false,
  stale: false,
  updatedAt: '2026-11-29T09:00:00.000Z',
  updatedBy: 'user_2abcDEFghiJKLmnoPQR',
  ...overrides,
});

const mountRow = (props: Record<string, unknown> = {}) =>
  mount(FlagRow, {
    props: { flag: flag(), pending: false, error: '', currentUserId: null, now: NOW, ...props },
    global: { stubs: { RouterLink: RouterLinkStub } },
  });

const metaTitle = (wrapper: ReturnType<typeof mountRow>) =>
  wrapper.get('[data-testid="flag-meta"] time').attributes('title');

describe('FlagRow', () => {
  it('exposes an accessible switch labelled and described by the row', () => {
    const wrapper = mountRow();
    const button = wrapper.get('[role="switch"]');
    expect(button.attributes('aria-checked')).toBe('false');
    expect(button.attributes('aria-labelledby')).toBe('flag-song-label');
    expect(button.attributes('aria-describedby')).toBe('flag-song-description');
    expect(wrapper.get('#flag-song-label').text()).toBe('Song studio');
  });

  it('emits toggle with the key on click', async () => {
    const wrapper = mountRow();
    await wrapper.get('[role="switch"]').trigger('click');
    expect(wrapper.emitted('toggle')).toEqual([['song']]);
  });

  it('stays focusable but inert while pending', async () => {
    const wrapper = mountRow({ pending: true });
    const button = wrapper.get('[role="switch"]');
    expect(button.attributes('aria-disabled')).toBe('true');
    expect(button.attributes('disabled')).toBeUndefined();
    await button.trigger('click');
    expect(wrapper.emitted('toggle')).toBeUndefined();
  });

  it('shows only the relative time, with who and exactly when in the tooltip', () => {
    const wrapper = mountRow();
    const meta = wrapper.get('[data-testid="flag-meta"]');
    const time = meta.get('time');
    expect(time.attributes('datetime')).toBe('2026-11-29T09:00:00.000Z');
    expect(meta.text()).toBe('3 hours ago');
    expect(metaTitle(wrapper)).toMatch(/^Changed .*2026.* by user_2abcDEFghiJKLmnoPQR$/);
  });

  it('names the current admin as "you" in the tooltip and marks seeded rows', () => {
    expect(metaTitle(mountRow({ currentUserId: 'user_2abcDEFghiJKLmnoPQR' }))).toMatch(
      /by you \(user_2abcDEFghiJKLmnoPQR\)$/,
    );
    expect(metaTitle(mountRow({ flag: flag({ updatedBy: null }) }))).toMatch(
      /^Seeded .* · default value$/,
    );
    const never = mountRow({ flag: flag({ updatedAt: null, updatedBy: null }) });
    expect(never.get('[data-testid="flag-meta"]').text()).toBe('Never changed');
    expect(never.find('time').exists()).toBe(false);
  });

  it('links registry rows to the surface they gate instead of showing the key', () => {
    const wrapper = mountRow();
    expect(wrapper.getComponent(RouterLinkStub).props('to')).toBe('/audio/song');
    expect(wrapper.find('code').exists()).toBe(false);
    expect(wrapper.get('#flag-song-description').classes()).toContain('tw-sr-only');
  });

  it('shows the key and the stale hint on stale rows and disables their switch', () => {
    const wrapper = mountRow({ flag: flag({ stale: true, group: null, path: null }) });
    expect(wrapper.findComponent(RouterLinkStub).exists()).toBe(false);
    expect(wrapper.get('code').text()).toBe('song');
    expect(wrapper.get('#flag-song-description').text()).toContain('No longer in the registry');
    expect(wrapper.get('[role="switch"]').attributes('disabled')).toBeDefined();
  });

  it('shows a row error and adds it to the switch description', () => {
    const wrapper = mountRow({ error: 'Could not update.' });
    expect(wrapper.get('[data-testid="flag-error"]').text()).toBe('Could not update.');
    expect(wrapper.get('[role="switch"]').attributes('aria-describedby')).toBe(
      'flag-song-description flag-song-error',
    );
  });
});
