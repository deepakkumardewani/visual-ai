import type { AdminFlagDto } from '@visual-ai/shared';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchAdminFlags = vi.fn();
const updateAdminFlag = vi.fn();
vi.mock('@/utils/adminFlagsApi', () => ({
  fetchAdminFlags: (...args: unknown[]) => fetchAdminFlags(...args),
  updateAdminFlag: (...args: unknown[]) => updateAdminFlag(...args),
}));

import { useAdminFlags } from '@/composables/useAdminFlags';
import { useAppStore } from '@/stores/app';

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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

async function loaded(flags: AdminFlagDto[] = [flag()]) {
  fetchAdminFlags.mockResolvedValue({ ok: true, data: flags });
  const admin = useAdminFlags();
  await admin.load();
  return admin;
}

describe('useAdminFlags', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    fetchAdminFlags.mockReset();
    updateAdminFlag.mockReset();
  });

  it('loads flags in API order; grouping is left to the page', async () => {
    const admin = await loaded([
      flag({ key: 'old', stale: true }),
      flag({ key: 'song', enabled: true }),
      flag({ key: 'video' }),
    ]);
    expect(admin.state.value).toBe('ready');
    expect(admin.flags.value.map((row) => row.key)).toEqual(['old', 'song', 'video']);
  });

  it('maps a failed load to error, and 429 to rate-limited', async () => {
    fetchAdminFlags.mockResolvedValue({ ok: false, status: 500 });
    const admin = useAdminFlags();
    await admin.load();
    expect(admin.state.value).toBe('error');
    fetchAdminFlags.mockResolvedValue({ ok: false, status: 429 });
    await admin.load();
    expect(admin.state.value).toBe('rate-limited');
  });

  it('flips optimistically, then merges the server row', async () => {
    const admin = await loaded();
    const request = deferred<unknown>();
    updateAdminFlag.mockReturnValue(request.promise);

    const pending = admin.toggle('song');
    expect(admin.flags.value[0]!.enabled).toBe(true);
    expect(admin.pendingKeys.value.has('song')).toBe(true);
    expect(updateAdminFlag).toHaveBeenCalledWith('song', true);

    const saved = flag({ enabled: true, updatedAt: '2026-11-29T09:00:00.000Z', updatedBy: 'u1' });
    request.resolve({ ok: true, data: saved });
    await pending;
    expect(admin.flags.value[0]).toEqual(saved);
    expect(admin.pendingKeys.value.has('song')).toBe(false);
    expect(admin.changedSinceLoad.value).toBe(true);
  });

  it('rolls back, keeps a row error and toasts when the save fails', async () => {
    const admin = await loaded([flag({ enabled: true })]);
    updateAdminFlag.mockResolvedValue({ ok: false, status: 500 });

    await admin.toggle('song');
    expect(admin.flags.value[0]!.enabled).toBe(true);
    expect(admin.changedSinceLoad.value).toBe(false);
    expect(admin.rowErrors.value.song).toContain('Could not update “Song studio”');
    const app = useAppStore();
    expect(app.snackbar).toBe(true);
    expect(app.snackbarText).toBe(admin.rowErrors.value.song);
  });

  it('uses specific copy for 429 and 404 failures', async () => {
    const admin = await loaded();
    updateAdminFlag.mockResolvedValue({ ok: false, status: 429 });
    await admin.toggle('song');
    expect(admin.rowErrors.value.song).toMatch(/Too many requests/);
    updateAdminFlag.mockResolvedValue({ ok: false, status: 404 });
    await admin.toggle('song');
    expect(admin.rowErrors.value.song).toMatch(/no longer in the registry/);
  });

  it('clears the row error on the next toggle', async () => {
    const admin = await loaded();
    updateAdminFlag.mockResolvedValueOnce({ ok: false, status: 500 });
    await admin.toggle('song');
    const request = deferred<unknown>();
    updateAdminFlag.mockReturnValue(request.promise);
    const pending = admin.toggle('song');
    expect(admin.rowErrors.value.song).toBeUndefined();
    request.resolve({ ok: true, data: flag({ enabled: true }) });
    await pending;
  });

  it('ignores a second toggle of the same key while one is in flight', async () => {
    const admin = await loaded();
    const request = deferred<unknown>();
    updateAdminFlag.mockReturnValue(request.promise);
    const first = admin.toggle('song');
    await admin.toggle('song');
    expect(updateAdminFlag).toHaveBeenCalledTimes(1);
    expect(admin.flags.value[0]!.enabled).toBe(true);
    request.resolve({ ok: true, data: flag({ enabled: true }) });
    await first;
  });

  it('does not toggle stale or unknown flags', async () => {
    const admin = await loaded([flag({ key: 'old', stale: true })]);
    await admin.toggle('old');
    await admin.toggle('missing');
    expect(updateAdminFlag).not.toHaveBeenCalled();
  });
});
