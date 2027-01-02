import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory } from 'vue-router';

const isSignedIn = ref<boolean | undefined>(false);

vi.mock('@/stores/flags', async () => (await import('@/test/flagsMock')).flagsModule);
vi.mock('vue-clerk', () => ({
  useUser: () => ({ isSignedIn }),
}));

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>();
  return {
    ...actual,
    createWebHistory: (...args: unknown[]) =>
      actual.createMemoryHistory(...(args as Parameters<typeof createMemoryHistory>)),
  };
});

const { default: router } = await import('@/router');

import { setFlags } from '@/test/flagsMock';

const FLAGGED_PATHS: Array<[string, string]> = [
  ['/video', 'video'],
  ['/audio/song', 'song'],
  ['/audio/music', 'music'],
  ['/audio/speech', 'speech'],
  ['/tools/image-watermark', 'image-watermark'],
  ['/tools/video-watermark', 'video-watermark'],
  ['/tools/autocaption', 'autocaption'],
  ['/tools/sketch', 'sketch'],
];

describe('router feature flags', () => {
  beforeEach(async () => {
    isSignedIn.value = true;
    setFlags('none');
    await router.push('/pricing');
  });

  it.each(FLAGGED_PATHS)('tags %s with the %s flag', (path, flag) => {
    expect(router.resolve(path).meta.flag).toBe(flag);
  });

  it.each(FLAGGED_PATHS)(
    'shows the coming-soon page for %s when its flag is off',
    async (path, flag) => {
      await router.push(path);
      expect(router.currentRoute.value.name).toBe('coming-soon');
      expect(router.currentRoute.value.path).toBe(`/coming-soon/${flag}`);
    },
  );

  it('shows coming soon, not signin, to signed-out visitors when the flag is off', async () => {
    isSignedIn.value = false;
    await router.push('/video');
    expect(router.currentRoute.value.path).toBe('/coming-soon/video');
  });

  it('sends a stale coming-soon URL to the live surface once the flag is on', async () => {
    setFlags(['video']);
    await router.push('/coming-soon/video');
    expect(router.currentRoute.value.path).toBe('/video');
  });

  it('404s an unknown coming-soon flag', async () => {
    await router.push('/coming-soon/nope');
    expect(router.currentRoute.value.name).toBe('not-found');
  });

  it.each(FLAGGED_PATHS)('opens %s when only its flag is on', async (path, flag) => {
    setFlags([flag as never]);
    await router.push(path);
    expect(router.currentRoute.value.path).toBe(path);
  });

  it('keeps unflagged routes reachable with every flag off', async () => {
    await router.push('/explore');
    expect(router.currentRoute.value.path).toBe('/explore');
  });

  it('registers the guarded admin flags page', () => {
    const route = router.getRoutes().find((r) => r.path === '/admin/flags');
    expect(route?.beforeEnter).toBeDefined();
  });
});

describe('router', () => {
  beforeEach(async () => {
    isSignedIn.value = false;
    localStorage.clear();
    vi.restoreAllMocks();
    await router.push('/');
  });

  it('allows public routes while signed out', async () => {
    await router.push('/pricing');
    expect(router.currentRoute.value.name).toBe('pricing');
  });

  it('redirects protected profile to signin when signed out', async () => {
    await router.push('/profile');
    expect(router.currentRoute.value.name).toBe('signin');
    expect(router.currentRoute.value.query.redirect).toBe('/profile');
  });

  it('stays on explore-image while auth is still unknown', async () => {
    isSignedIn.value = undefined;
    await router.push('/explore/abc');
    expect(router.currentRoute.value.name).toBe('explore-image');
  });

  it('allows protected routes when signed in', async () => {
    isSignedIn.value = true;
    await router.push('/profile');
    expect(router.currentRoute.value.name).toBe('profile');
  });

  it('rewrites invalid create feature params to /create', async () => {
    await router.push('/create/not-a-real-tool');
    expect(router.currentRoute.value.path).toBe('/create');
    expect(router.currentRoute.value.name).toBe('create');
  });

  it('keeps a valid create feature param', async () => {
    await router.push('/create/upscale');
    expect(router.currentRoute.value.path).toBe('/create/upscale');
  });

  it('redirects /dashboard to /create and maps tool query', async () => {
    await router.push('/dashboard?tool=colorize&model=flux');
    expect(router.currentRoute.value.path).toBe('/create/colorize');
    expect(router.currentRoute.value.query.model).toBe('flux');
  });

  it('redirects /dashboard without a tool to /create', async () => {
    await router.push('/dashboard');
    expect(router.currentRoute.value.path).toBe('/create');
  });

  it('renders unknown paths as not-found without redirecting', async () => {
    await router.push('/definitely/not/a/page');
    expect(router.currentRoute.value.name).toBe('not-found');
    expect(router.currentRoute.value.path).toBe('/definitely/not/a/page');
  });

  it('scrolls to the top on every navigation', () => {
    const scroll = router.options.scrollBehavior;
    expect(scroll?.({} as never, {} as never, null)).toEqual({ top: 0 });
  });

  it('reloads once when a dynamic import fails', async () => {
    const assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign },
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    router.addRoute({
      path: '/force-dynamic-error',
      name: 'force-dynamic-error',
      component: () =>
        Promise.reject(new Error('Failed to fetch dynamically imported module ./Foo.js')),
    });
    await router.push('/force-dynamic-error').catch(() => undefined);
    expect(localStorage.getItem('vite:dynamic-reload')).toBe('true');
    expect(assign).toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });

  it('logs when a second dynamic import reload still fails', async () => {
    localStorage.setItem('vite:dynamic-reload', 'true');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    router.addRoute({
      path: '/force-dynamic-error-2',
      name: 'force-dynamic-error-2',
      component: () =>
        Promise.reject(new Error('Failed to fetch dynamically imported module ./Bar.js')),
    });
    await router.push('/force-dynamic-error-2').catch(() => undefined);
    expect(error).toHaveBeenCalled();
  });

  it('logs unrelated router errors', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    router.addRoute({
      path: '/force-other-error',
      name: 'force-other-error',
      component: () => Promise.reject(new Error('chunk missing')),
    });
    await router.push('/force-other-error').catch(() => undefined);
    expect(error).toHaveBeenCalled();
  });

  it('registers the primitives playground in development', () => {
    expect(router.hasRoute('dev-primitives')).toBe(true);
  });

  it('loads lazy route components', async () => {
    for (const route of router.getRoutes()) {
      const raw = route.components?.default;
      if (typeof raw === 'function') {
        await Promise.resolve((raw as () => Promise<unknown>)()).catch(() => undefined);
      }
    }
  });
});

describe('media surface routes', () => {
  it('marks exactly the redesigned media screens', () => {
    const marked = router
      .getRoutes()
      .filter((route) => route.meta.mediaSurface)
      .map((route) => route.path);

    expect(marked.sort()).toEqual(
      [...FLAGGED_PATHS.map(([path]) => path), '/library', '/coming-soon/:flag'].sort(),
    );
  });

  it.each(['/create', '/create/image', '/explore'])('leaves %s unmarked', (path) => {
    expect(router.resolve(path).meta.mediaSurface).toBeUndefined();
  });
});
