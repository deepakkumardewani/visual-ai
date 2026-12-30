import { request as playwrightRequest, type Page } from '@playwright/test';

import { FEATURE_FLAG_KEYS, FEATURE_FLAGS, type FeatureFlagKey } from '@visual-ai/shared';

import { expect, test } from '../fixtures/qa';
import { API_URL, requireEnv } from '../support/env';
import {
  adminFlagRows,
  allFlags,
  stubAdminAccess,
  stubAdminFlags,
  stubFlags,
} from '../support/flagsMock';
import { gotoStudio } from '../support/studio';
import { markIntroSeen } from '../support/subscriptionState';

// Evidence PNGs land in the repo-level agent_docs/qa tree (playwright runs from apps/web).
const shotPath = (name: string) => `../../agent_docs/qa/feature-flags/${name}.png`;

const FLAGS_API_PATH = '/flags';
const GATED_API_PATH =
  /\/generate\/(?:audio|tools)\/|\/generate\/(?:[a-z-]+\/)?video\/?$|\/prompt\/lyrics/;
const FAILED_RESOURCE = /Failed to load resource|ERROR api .* → 500/;

interface Surface {
  key: FeatureFlagKey;
  path: string;
  /** Header nav item test id suffix (the route name). */
  routeName: string;
  menu: 'audio' | 'tools' | null;
}

const SURFACES: readonly Surface[] = [
  { key: 'video', path: '/video', routeName: 'video', menu: null },
  { key: 'song', path: '/audio/song', routeName: 'audio-song', menu: 'audio' },
  { key: 'music', path: '/audio/music', routeName: 'audio-music', menu: 'audio' },
  { key: 'speech', path: '/audio/speech', routeName: 'audio-speech', menu: 'audio' },
  {
    key: 'image-watermark',
    path: '/tools/image-watermark',
    routeName: 'tools-image-watermark',
    menu: 'tools',
  },
  {
    key: 'video-watermark',
    path: '/tools/video-watermark',
    routeName: 'tools-video-watermark',
    menu: 'tools',
  },
  { key: 'autocaption', path: '/tools/autocaption', routeName: 'tools-autocaption', menu: 'tools' },
  { key: 'sketch', path: '/tools/sketch', routeName: 'tools-sketch', menu: 'tools' },
];

const pathnameOf = (page: Page) => new URL(page.url()).pathname;

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');

test.beforeAll(async () => {
  await markIntroSeen(E2E_USER_ID);
});

test.describe('feature flags: surfaces off', () => {
  test(
    'all eight surfaces are hidden from the header nav',
    { tag: '@critical' },
    async ({ page }) => {
      await stubFlags(page, allFlags(false));
      await gotoStudio(page);

      // Always-on tabs prove the nav rendered, so the absences below are not vacuous.
      await expect(page.getByTestId('nav-tab-create')).toBeVisible();
      await expect(page.getByTestId('nav-tab-explore')).toBeVisible();
      await expect(page.getByTestId('nav-tab-assets')).toBeVisible();

      await expect(page.getByTestId('nav-tab-video')).toHaveCount(0);
      await expect(page.getByTestId('nav-menu-audio')).toHaveCount(0);
      await expect(page.getByTestId('nav-menu-tools')).toHaveCount(0);
      await page.screenshot({ path: shotPath('nav-all-off') });
    },
  );

  test('only the enabled surfaces stay in their nav menus', { tag: '@high' }, async ({ page }) => {
    await stubFlags(page, { music: true, sketch: true });
    await gotoStudio(page);

    await expect(page.getByTestId('nav-tab-video')).toHaveCount(0);

    await page.getByTestId('nav-menu-audio').click();
    await expect(page.getByTestId('nav-menu-item-audio-music')).toBeVisible();
    await expect(page.getByTestId('nav-menu-item-audio-song')).toHaveCount(0);
    await expect(page.getByTestId('nav-menu-item-audio-speech')).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByTestId('nav-menu-tools').click();
    await expect(page.getByTestId('nav-menu-item-tools-sketch')).toBeVisible();
    await expect(page.getByTestId('nav-menu-item-tools-image-watermark')).toHaveCount(0);
    await expect(page.getByTestId('nav-menu-item-tools-video-watermark')).toHaveCount(0);
    await expect(page.getByTestId('nav-menu-item-tools-autocaption')).toHaveCount(0);
  });

  for (const surface of SURFACES) {
    test(
      `direct URL ${surface.path} redirects to /create while ${surface.key} is off`,
      { tag: '@critical' },
      async ({ page }) => {
        await stubFlags(page, allFlags(false));
        await page.goto(surface.path);

        await expect.poll(() => pathnameOf(page)).toMatch(/^\/create(\/|$)/);
        await expect(page.getByTestId('composer-textarea-input')).toBeVisible();
      },
    );
  }

  test(
    'a surface stays reachable once its own flag is on',
    { tag: '@critical' },
    async ({ page }) => {
      // Non-vacuity for the redirect tests: with only video on, /video is not bounced.
      await stubFlags(page, { video: true });
      await page.goto('/video');

      await expect.poll(() => pathnameOf(page)).toBe('/video');
      await expect(page.getByTestId('nav-tab-video')).toBeVisible();

      // And another surface is still gated.
      await page.goto('/audio/song');
      await expect.poll(() => pathnameOf(page)).toMatch(/^\/create(\/|$)/);
    },
  );

  test(
    'browsing with every flag off sends no gated API calls',
    { tag: '@high' },
    async ({ page }) => {
      const gatedRequests: string[] = [];
      page.on('request', (request) => {
        if (GATED_API_PATH.test(new URL(request.url()).pathname)) gatedRequests.push(request.url());
      });
      await stubFlags(page, allFlags(false));

      await gotoStudio(page);
      await page.getByTestId('nav-tab-assets').click();
      await expect.poll(() => pathnameOf(page)).toBe('/library');
      await page.getByTestId('nav-tab-explore').click();
      await expect.poll(() => pathnameOf(page)).toBe('/explore');

      expect(gatedRequests).toEqual([]);
    },
  );
});

test.describe('feature flags: real API', () => {
  test(
    'the e2e user sees every flag on and every surface in the nav',
    { tag: '@critical' },
    async ({ page }) => {
      const flagsResponse = page.waitForResponse(
        (res) => new URL(res.url()).pathname === FLAGS_API_PATH && res.request().method() === 'GET',
      );
      await gotoStudio(page);
      const response = await flagsResponse;

      expect(response.headers()['cache-control']).toContain('no-store');
      const body = (await response.json()) as { flags: Record<string, boolean> };
      expect(Object.keys(body.flags).sort()).toEqual([...FEATURE_FLAG_KEYS].sort());
      expect(Object.values(body.flags).every(Boolean)).toBe(true);

      await expect(page.getByTestId('nav-tab-video')).toBeVisible();
      await expect(page.getByTestId('nav-menu-audio')).toBeVisible();
      await expect(page.getByTestId('nav-menu-tools')).toBeVisible();
      await page.screenshot({ path: shotPath('nav-e2e-user-all-on') });
    },
  );

  test(
    'GET /flags is public while the admin endpoints reject anonymous callers',
    { tag: '@high' },
    async () => {
      // Fresh context: no Clerk session, so no user and no e2e override.
      const request = await playwrightRequest.newContext();
      const flags = await request.get(`${API_URL}/flags`);
      expect(flags.status()).toBe(200);
      const body = (await flags.json()) as { flags: Record<string, unknown> };
      expect(Object.keys(body.flags).sort()).toEqual([...FEATURE_FLAG_KEYS].sort());
      expect(Object.values(body.flags).every((value) => typeof value === 'boolean')).toBe(true);

      expect((await request.get(`${API_URL}/admin/flags`)).status()).toBe(401);
      const patch = await request.patch(`${API_URL}/admin/flags/song`, { data: { enabled: true } });
      expect(patch.status()).toBe(401);
      await request.dispose();
    },
  );
});

test.describe('feature flags: admin dashboard', () => {
  test('admin toggles a flag on and off', { tag: '@critical' }, async ({ page }) => {
    const stub = await stubAdminFlags(page, { rows: adminFlagRows() });
    await page.goto('/admin/flags');

    await expect(page.getByRole('heading', { name: 'Feature flags', level: 1 })).toBeVisible();
    for (const flag of FEATURE_FLAGS) {
      await expect(
        page.getByTestId(`flag-section-${flag.group}`).getByTestId(`flag-row-${flag.key}`),
      ).toBeVisible();
    }
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([/^Studios/, /^Tools/]);
    await expect(page.getByTestId('flag-section-stale')).toHaveCount(0);
    const songSwitch = page.getByTestId('flag-switch-song');
    await expect(songSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('flags-summary')).toHaveText('0 of 8 live');
    await expect(page.getByTestId('flags-reload-hint')).toHaveCount(0);

    await songSwitch.click();
    await expect(songSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('flags-summary')).toHaveText('1 of 8 live');
    await expect(page.getByTestId('flags-reload-hint')).toBeVisible();
    const songMeta = page.getByTestId('flag-row-song').getByTestId('flag-meta');
    await expect(songMeta).toHaveText('just now');
    await expect(songMeta.locator('time')).toHaveAttribute('title', /^Changed /);
    expect(stub.patches).toEqual([{ key: 'song', enabled: true }]);
    await page.screenshot({ path: shotPath('admin-toggled-on') });

    await songSwitch.click();
    await expect(songSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(page.getByTestId('flags-summary')).toHaveText('0 of 8 live');
    expect(stub.patches).toEqual([
      { key: 'song', enabled: true },
      { key: 'song', enabled: false },
    ]);

    // A reload re-reads the server state, which the stub kept as OFF.
    await page.reload();
    await expect(page.getByTestId('flag-switch-song')).toHaveAttribute('aria-checked', 'false');
  });

  test('the real admin list shows every registry flag', { tag: '@high' }, async ({ page }) => {
    // Read-only against the real API: the e2e user is an admin, nothing is toggled.
    await page.goto('/admin/flags');

    await expect(page.getByRole('heading', { name: 'Feature flags', level: 1 })).toBeVisible();
    for (const flag of FEATURE_FLAGS) {
      await expect(page.getByTestId(`flag-row-${flag.key}`)).toBeVisible();
      await expect(page.getByTestId(`flag-switch-${flag.key}`)).toHaveAttribute(
        'aria-checked',
        /^(true|false)$/,
      );
    }
  });

  test('a non-admin is blocked from /admin/flags', { tag: '@critical' }, async ({ page }) => {
    const access = await stubAdminAccess(page, false);
    const adminList = await stubAdminFlags(page, { rows: adminFlagRows() });

    await page.goto('/admin/flags');

    await expect.poll(() => access.checks()).toBeGreaterThan(0);
    await expect.poll(() => pathnameOf(page)).not.toContain('/admin');
    await expect(page.getByRole('heading', { name: 'Feature flags', level: 1 })).toHaveCount(0);
    await expect(page.getByTestId('flag-row-song')).toHaveCount(0);
    expect(adminList.patches).toEqual([]);
  });
});

// Stubbed 5xx answers make Chrome log "Failed to load resource"; allowed only in this block.
test.describe('feature flags: stubbed server failures', () => {
  test.use({ expectedConsoleErrors: [FAILED_RESOURCE] });

  test('a failed flags fetch fails closed', { tag: '@high' }, async ({ page }) => {
    await stubFlags(page, 'fail');
    await page.goto('/tools/sketch');

    await expect.poll(() => pathnameOf(page)).toMatch(/^\/create(\/|$)/);
    await expect(page.getByTestId('nav-menu-tools')).toHaveCount(0);
  });

  test(
    'a failed toggle rolls back the optimistic switch',
    { tag: '@critical' },
    async ({ page }) => {
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const stub = await stubAdminFlags(page, {
        rows: adminFlagRows(),
        beforePatch: () => gate,
        patchFailureStatus: 500,
      });
      await page.goto('/admin/flags');
      const speechSwitch = page.getByTestId('flag-switch-speech');
      await expect(speechSwitch).toHaveAttribute('aria-checked', 'false');

      await speechSwitch.click();
      // Optimistic: the switch flips and shows busy before the server has answered.
      await expect(speechSwitch).toHaveAttribute('aria-checked', 'true');
      await expect(speechSwitch).toHaveAttribute('aria-busy', 'true');
      await expect(page.getByTestId('flags-summary')).toHaveText('1 of 8 live');

      release();
      await expect(speechSwitch).toHaveAttribute('aria-checked', 'false');
      await expect(speechSwitch).not.toHaveAttribute('aria-busy', 'true');
      await expect(page.getByTestId('flags-summary')).toHaveText('0 of 8 live');
      await expect(page.getByTestId('flag-row-speech').getByTestId('flag-error')).toBeVisible();
      await expect(page.getByTestId('flags-reload-hint')).toHaveCount(0);
      expect(stub.patches).toEqual([{ key: 'speech', enabled: true }]);
      await page.screenshot({ path: shotPath('admin-rollback') });
    },
  );
});
