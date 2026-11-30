import { describe, expect, it, vi } from 'vitest';

import { FLAG_FALLBACK, flagGuard } from '@/router/flagGuard';

const deps = (enabled: string[] = []) => ({
  ensureLoaded: vi.fn().mockResolvedValue(undefined),
  isEnabled: (key: string) => enabled.includes(key),
});

describe('flagGuard', () => {
  it('lets unflagged routes through', async () => {
    expect(await flagGuard({ meta: {} }, deps())).toBe(true);
  });

  it('redirects a disabled surface to /create', async () => {
    expect(await flagGuard({ meta: { flag: 'video' } }, deps())).toEqual(FLAG_FALLBACK);
    expect(FLAG_FALLBACK).toEqual({ path: '/create' });
  });

  it('lets an enabled surface through', async () => {
    expect(await flagGuard({ meta: { flag: 'video' } }, deps(['video']))).toBe(true);
  });

  it('loads flags before deciding, even for unflagged routes', async () => {
    const d = deps();
    await flagGuard({ meta: {} }, d);
    expect(d.ensureLoaded).toHaveBeenCalledTimes(1);
  });
});
