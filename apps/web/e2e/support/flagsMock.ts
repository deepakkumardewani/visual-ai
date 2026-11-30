import type { Page, Route } from '@playwright/test';

import {
  FEATURE_FLAGS,
  FEATURE_FLAG_KEYS,
  type AdminFlagDto,
  type FeatureFlagKey,
  type FlagStates,
} from '@visual-ai/shared';

import { API_URL, E2E_WEB_ORIGIN } from './env';

const API_ORIGIN = new URL(API_URL).origin;
const FLAGS_PATH = '/flags';
const ADMIN_FLAGS_PATH = '/admin/flags';
const ADMIN_FLAG_ITEM_PATH = /^\/admin\/flags\/([^/]+)$/;
const SEEDED_AT = '2026-01-01T00:00:00.000Z';
const STUB_ADMIN_ID = 'user_stub_admin';
const HTTP_NO_CONTENT = 204;
const HTTP_OK = 200;
const HTTP_SERVER_ERROR = 500;

export function allFlags(enabled: boolean): FlagStates {
  return Object.fromEntries(FEATURE_FLAG_KEYS.map((key) => [key, enabled])) as FlagStates;
}

/** The API is cross-origin, so a stub must answer the preflight and echo CORS on every reply. */
function corsHeaders(route: Route): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': E2E_WEB_ORIGIN,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
    'Access-Control-Allow-Headers':
      route.request().headers()['access-control-request-headers'] ?? 'content-type,authorization',
  };
}

/** Answers the preflight; true when the request was only a preflight. */
async function answerPreflight(route: Route): Promise<boolean> {
  if (route.request().method() !== 'OPTIONS') return false;
  await route.fulfill({ status: HTTP_NO_CONTENT, headers: corsHeaders(route) });
  return true;
}

function apiPath(url: string): string | null {
  const parsed = new URL(url);
  return parsed.origin === API_ORIGIN ? parsed.pathname : null;
}

/** Stubs GET /flags (the public per-user flag state the web reads on every navigation). */
export async function stubFlags(
  page: Page,
  states: Partial<FlagStates> | 'fail',
): Promise<{ requests: () => number }> {
  let count = 0;
  await page.route(
    (url) => apiPath(url.href) === FLAGS_PATH,
    async (route) => {
      if (await answerPreflight(route)) return;
      count += 1;
      if (states === 'fail') {
        await route.fulfill({ status: HTTP_SERVER_ERROR, headers: corsHeaders(route), json: {} });
        return;
      }
      await route.fulfill({
        status: HTTP_OK,
        headers: { ...corsHeaders(route), 'Cache-Control': 'no-store' },
        json: { flags: { ...allFlags(false), ...states } },
      });
    },
  );
  return { requests: () => count };
}

export function adminFlagRows(on: readonly FeatureFlagKey[] = []): AdminFlagDto[] {
  return FEATURE_FLAGS.map((flag) => ({
    key: flag.key,
    label: flag.label,
    description: flag.description,
    group: flag.group,
    path: flag.path,
    enabled: on.includes(flag.key),
    stale: false,
    updatedAt: SEEDED_AT,
    updatedBy: null,
  }));
}

export interface AdminFlagsStub {
  /** Bodies of every PATCH, keyed by flag. */
  patches: { key: string; enabled: boolean }[];
}

interface AdminFlagsStubOptions {
  rows: AdminFlagDto[];
  /** Awaited before each PATCH is answered; lets a test observe the optimistic state. */
  beforePatch?: () => Promise<void>;
  /** When set, every PATCH fails with this status instead of persisting. */
  patchFailureStatus?: number;
}

/** Stateful stub of GET /admin/flags and PATCH /admin/flags/:key. */
export async function stubAdminFlags(
  page: Page,
  options: AdminFlagsStubOptions,
): Promise<AdminFlagsStub> {
  const stub: AdminFlagsStub = { patches: [] };
  const rows = options.rows.map((row) => ({ ...row }));

  await page.route(
    (url) => {
      const path = apiPath(url.href);
      return path === ADMIN_FLAGS_PATH || (path !== null && ADMIN_FLAG_ITEM_PATH.test(path));
    },
    async (route) => {
      if (await answerPreflight(route)) return;
      const request = route.request();
      const headers = corsHeaders(route);
      const path = apiPath(request.url()) ?? '';

      if (request.method() === 'GET') {
        await route.fulfill({ status: HTTP_OK, headers, json: { flags: rows } });
        return;
      }

      const key = decodeURIComponent(ADMIN_FLAG_ITEM_PATH.exec(path)?.[1] ?? '');
      const { enabled } = request.postDataJSON() as { enabled: boolean };
      stub.patches.push({ key, enabled });
      await options.beforePatch?.();
      if (options.patchFailureStatus) {
        await route.fulfill({
          status: options.patchFailureStatus,
          headers,
          json: { message: 'stubbed failure' },
        });
        return;
      }
      const row = rows.find((candidate) => candidate.key === key);
      if (row)
        Object.assign(row, {
          enabled,
          updatedAt: new Date().toISOString(),
          updatedBy: STUB_ADMIN_ID,
        });
      await route.fulfill({ status: HTTP_OK, headers, json: { flag: row } });
    },
  );
  return stub;
}

const ADMIN_ACCESS_URL = /\/feedback\/admin\/access$/;

/** Stubs the admin guard's access check (GET /feedback/admin/access). */
export async function stubAdminAccess(
  page: Page,
  isAdmin: boolean,
): Promise<{ checks: () => number }> {
  let count = 0;
  await page.route(ADMIN_ACCESS_URL, async (route) => {
    if (await answerPreflight(route)) return;
    count += 1;
    await route.fulfill({ status: HTTP_OK, headers: corsHeaders(route), json: { isAdmin } });
  });
  return { checks: () => count };
}
