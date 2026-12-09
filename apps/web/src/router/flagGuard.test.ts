import { describe, expect, it, vi } from 'vitest';

import {
  COMING_SOON_ROUTE,
  FLAG_FALLBACK,
  comingSoonPageGuard,
  flagGuard,
} from '@/router/flagGuard';

const deps = (enabled: string[] = []) => ({
  ensureLoaded: vi.fn().mockResolvedValue(undefined),
  isEnabled: (key: string) => enabled.includes(key),
});

describe('flagGuard', () => {
  it('lets unflagged routes through', async () => {
    expect(await flagGuard({ meta: {} }, deps())).toBe(true);
  });

  it('sends a disabled surface to its coming-soon page', async () => {
    expect(await flagGuard({ meta: { flag: 'video' } }, deps())).toEqual({
      name: COMING_SOON_ROUTE,
      params: { flag: 'video' },
    });
  });

  it('falls back to /create for a disabled flag with no coming-soon copy', async () => {
    expect(await flagGuard({ meta: { flag: 'nope' as never } }, deps())).toEqual(FLAG_FALLBACK);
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

describe('comingSoonPageGuard', () => {
  const to = (flag: string) => ({ params: { flag }, path: `/coming-soon/${flag}` });

  it('renders for a flag that is still off', () => {
    expect(comingSoonPageGuard(to('video'), () => false)).toBe(true);
  });

  it('sends a stale bookmark to the live surface once the flag is on', () => {
    expect(comingSoonPageGuard(to('video'), () => true)).toEqual({ path: '/video' });
  });

  it('404s an unknown flag', () => {
    expect(comingSoonPageGuard(to('nope'), () => false)).toMatchObject({ name: 'not-found' });
  });
});
