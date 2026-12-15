import { clerk } from '@clerk/testing/playwright';
import type { APIResponse, Page } from '@playwright/test';

import { expect, test } from '../fixtures/qa';
import { API_URL, requireEnv } from '../support/env';
import {
  countMediaAssets,
  deleteLibraryAssetsByToken,
  readStoredAsset,
  seedLibraryAsset,
  type SeededAsset,
} from '../support/mediaAssetSeed';
import { readCredits } from '../support/proPerksSeed';
import { gotoStudio } from '../support/studio';

const E2E_USER_ID = requireEnv('E2E_CLERK_USER_ID');
const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const BULK_MAX = 100;
const UNKNOWN_OBJECT_ID = '000000000000000000000000';
const MINUTE_MS = 60_000;
const PAGE_SIZE = 2;
const PAGING_ROWS = 5;
const MAX_PAGES = 10;

type ListedAsset = { id: string; title: string; favorite?: boolean };
type ListPage = { items: ListedAsset[]; nextCursor: string | null };
type BulkResult = { id: string; status: 'deleted' | 'not_found'; cloudinaryFailed: boolean };

let token = '';

test.beforeEach(() => {
  token = Math.random().toString(36).slice(2, 10);
});

test.afterEach(async () => {
  await deleteLibraryAssetsByToken(token);
});

async function bearer(page: Page): Promise<string> {
  await clerk.loaded({ page });
  return page.evaluate(async () => {
    const jwt = await window.Clerk.session?.getToken();
    if (!jwt) throw new Error('[e2e] Clerk session token unavailable');
    return jwt;
  });
}

type Api = {
  get: (path: string) => Promise<APIResponse>;
  patch: (path: string, data: unknown) => Promise<APIResponse>;
  post: (path: string, data: unknown) => Promise<APIResponse>;
};

async function authedApi(page: Page): Promise<Api> {
  await gotoStudio(page);
  const headers = { Authorization: `Bearer ${await bearer(page)}` };
  return {
    get: (path) => page.request.get(`${API_URL}${path}`, { headers }),
    patch: (path, data) => page.request.patch(`${API_URL}${path}`, { headers, data }),
    post: (path, data) => page.request.post(`${API_URL}${path}`, { headers, data }),
  };
}

async function list(api: Api, query: string): Promise<ListPage> {
  const res = await api.get(`/media/assets?${query}`);
  expect(res.status(), `GET /media/assets?${query}: ${await res.text()}`).toBe(HTTP_OK);
  return (await res.json()) as ListPage;
}

const idsOf = (listed: ListPage) => listed.items.map((item) => item.id);

function seedMine(label: string, extra: Partial<Parameters<typeof seedLibraryAsset>[0]> = {}) {
  return seedLibraryAsset({ userId: E2E_USER_ID, token, label, ...extra });
}

test('@critical GET /media/assets with feature, q, sort and favorite returns only owned matching assets', async ({
  page,
}) => {
  const base = Date.now() - 10 * MINUTE_MS;
  const a = await seedMine('a', {
    feature: 'music',
    favorite: true,
    durationSec: 5,
    createdAt: new Date(base),
  });
  const b = await seedMine('b', {
    feature: 'song',
    durationSec: 30,
    createdAt: new Date(base + MINUTE_MS),
  });
  const c = await seedMine('c', {
    feature: 'music',
    durationSec: 10,
    createdAt: new Date(base + 2 * MINUTE_MS),
  });
  const foreign = await seedLibraryAsset({
    userId: `user_e2e_foreign_${token}`,
    token,
    label: 'f',
    feature: 'music',
    favorite: true,
    durationSec: 99,
  });
  const api = await authedApi(page);
  const q = `q=${token}`;

  const everything = await list(api, q);
  expect(idsOf(everything).sort()).toEqual([a.id, b.id, c.id].sort());
  expect(idsOf(everything)).not.toContain(foreign.id);

  expect(idsOf(await list(api, `${q}&feature=music`)).sort()).toEqual([a.id, c.id].sort());
  expect(idsOf(await list(api, `${q}&feature=song`))).toEqual([b.id]);
  expect(idsOf(await list(api, `${q}&favorite=true`))).toEqual([a.id]);
  expect(idsOf(await list(api, `${q}&feature=song&favorite=true`))).toEqual([]);
  expect(idsOf(await list(api, `q=${token}-b`))).toEqual([b.id]);

  expect(idsOf(await list(api, `${q}&sort=newest`))).toEqual([c.id, b.id, a.id]);
  expect(idsOf(await list(api, `${q}&sort=oldest`))).toEqual([a.id, b.id, c.id]);
  expect(idsOf(await list(api, `${q}&sort=title`))).toEqual([a.id, b.id, c.id]);
  expect(idsOf(await list(api, `${q}&sort=longest`))).toEqual([b.id, c.id, a.id]);
  expect(idsOf(await list(api, `${q}&sort=favorites`))).toEqual([a.id, c.id, b.id]);

  for (const bad of ['favorite=false', 'sort=bogus', 'feature=nope']) {
    const res = await api.get(`/media/assets?${q}&${bad}`);
    expect(res.status(), bad).toBe(HTTP_BAD_REQUEST);
  }
});

test('@critical PATCH rename and favorite persist and a non-owner is refused', async ({ page }) => {
  const mine = await seedMine('mine');
  const foreign = await seedLibraryAsset({
    userId: `user_e2e_foreign_${token}`,
    token,
    label: 'f',
  });
  const api = await authedApi(page);
  const renamed = `e2e-renamed-${token}`;

  const renameRes = await api.patch(`/media/assets/${mine.id}`, { title: `  ${renamed}  ` });
  expect(renameRes.status()).toBe(HTTP_OK);
  expect(((await renameRes.json()) as ListedAsset).title).toBe(renamed);

  const favRes = await api.patch(`/media/assets/${mine.id}`, { favorite: true });
  expect(favRes.status()).toBe(HTTP_OK);
  expect(((await favRes.json()) as ListedAsset).favorite).toBe(true);

  expect(await readStoredAsset(mine.id)).toEqual({ title: renamed, favorite: true });
  const found = await list(api, `q=${renamed}&favorite=true`);
  expect(idsOf(found)).toEqual([mine.id]);

  const unfavRes = await api.patch(`/media/assets/${mine.id}`, { favorite: false });
  expect(((await unfavRes.json()) as ListedAsset).favorite).toBe(false);
  expect(idsOf(await list(api, `q=${renamed}&favorite=true`))).toEqual([]);

  for (const body of [{ title: '   ' }, {}]) {
    const res = await api.patch(`/media/assets/${mine.id}`, body);
    expect(res.status(), JSON.stringify(body)).toBe(HTTP_BAD_REQUEST);
  }
  expect((await readStoredAsset(mine.id))?.title).toBe(renamed);

  const refused = await api.patch(`/media/assets/${foreign.id}`, {
    title: 'hijacked',
    favorite: true,
  });
  expect(refused.status()).toBe(HTTP_NOT_FOUND);
  expect(await readStoredAsset(foreign.id)).toEqual({ title: foreign.title });

  const missing = await api.patch(`/media/assets/${UNKNOWN_OBJECT_ID}`, { title: 'x' });
  expect(missing.status()).toBe(HTTP_NOT_FOUND);
});

test('@critical bulk delete returns per-id results and is capped at 100', async ({ page }) => {
  const owned = [await seedMine('a'), await seedMine('b'), await seedMine('c')];
  const api = await authedApi(page);
  const creditsBefore = await readCredits(E2E_USER_ID);

  const res = await api.post('/media/assets/delete', {
    ids: [...owned.map((asset) => asset.id), owned[0].id],
  });
  expect(res.status()).toBe(HTTP_OK);
  const { results } = (await res.json()) as { results: BulkResult[] };
  expect(results.map((r) => r.id).sort()).toEqual(owned.map((asset) => asset.id).sort());
  for (const result of results) {
    expect(result.status).toBe('deleted');
    expect(result.cloudinaryFailed).toBe(false);
  }
  expect(await countMediaAssets(owned.map((asset) => asset.id))).toBe(0);
  expect(await readCredits(E2E_USER_ID)).toEqual(creditsBefore);

  const survivor = await seedMine('keep');
  const tooMany = Array.from({ length: BULK_MAX }, (_, i) =>
    i.toString(16).padStart(24, '0'),
  ).concat(survivor.id);
  const capped = await api.post('/media/assets/delete', { ids: tooMany });
  expect(capped.status()).toBe(HTTP_BAD_REQUEST);
  expect(await countMediaAssets([survivor.id])).toBe(1);

  for (const body of [{ ids: [] }, {}]) {
    const bad = await api.post('/media/assets/delete', body);
    expect(bad.status(), JSON.stringify(body)).toBe(HTTP_BAD_REQUEST);
  }
});

test('@high bulk delete reports unknown and foreign ids as not_found without touching them', async ({
  page,
}) => {
  const mine = await seedMine('mine');
  const foreign = await seedLibraryAsset({
    userId: `user_e2e_foreign_${token}`,
    token,
    label: 'f',
  });
  const api = await authedApi(page);

  const res = await api.post('/media/assets/delete', {
    ids: [mine.id, foreign.id, UNKNOWN_OBJECT_ID],
  });
  expect(res.status()).toBe(HTTP_OK);
  const { results } = (await res.json()) as { results: BulkResult[] };
  const byId = new Map(results.map((r) => [r.id, r.status]));
  expect(byId.get(mine.id)).toBe('deleted');
  expect(byId.get(foreign.id)).toBe('not_found');
  expect(byId.get(UNKNOWN_OBJECT_ID)).toBe('not_found');
  expect(await countMediaAssets([foreign.id])).toBe(1);

  const atCap = Array.from({ length: BULK_MAX }, (_, i) => i.toString(16).padStart(24, '0'));
  const boundary = await api.post('/media/assets/delete', { ids: atCap });
  expect(boundary.status()).toBe(HTTP_OK);
});

test('@high paging across equal sort keys returns each item once', async ({ page }) => {
  const sameInstant = new Date(Date.now() - MINUTE_MS);
  const seeded: SeededAsset[] = [];
  for (let i = 0; i < PAGING_ROWS; i += 1) {
    seeded.push(
      await seedMine(`p${i}`, { createdAt: sameInstant, durationSec: 7, favorite: i < 2 }),
    );
  }
  const api = await authedApi(page);
  const expected = seeded.map((asset) => asset.id).sort();

  for (const sort of ['newest', 'oldest', 'longest', 'favorites']) {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const suffix: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
      const next: ListPage = await list(api, `q=${token}&sort=${sort}&limit=${PAGE_SIZE}${suffix}`);
      seen.push(...idsOf(next));
      cursor = next.nextCursor;
      pages += 1;
    } while (cursor && pages < MAX_PAGES);
    expect(cursor, `${sort}: cursor chain must end`).toBeNull();
    expect(pages, `${sort}: page count`).toBe(Math.ceil(PAGING_ROWS / PAGE_SIZE));
    expect(new Set(seen).size, `${sort}: duplicates`).toBe(seen.length);
    expect([...seen].sort(), sort).toEqual(expected);
  }
});
