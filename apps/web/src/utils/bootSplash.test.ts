import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BOOT_ATTR, BOOT_STATE_READY, markAppBooted, mountWhenRouterReady } from './bootSplash';

const INDEX_HTML = readFileSync(path.resolve(__dirname, '../../index.html'), 'utf8');
const BOOT_SCRIPT_MARKER = 'data-prerendered-path';
const PRERENDER_ATTR = 'data-prerendered-path';

/** The real inline boot script from index.html, so the test fails if the shipped gate changes. */
function extractBootScript(): string {
  const scripts = [...INDEX_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const boot = scripts.find((body) => body.includes(BOOT_SCRIPT_MARKER));
  if (!boot) throw new Error('index.html boot script not found');
  return boot;
}

function extractBootStyle(): string {
  const style = INDEX_HTML.match(/<style>([\s\S]*?)<\/style>/);
  if (!style) throw new Error('index.html boot style not found');
  return style[1];
}

function runBootScript(pathname: string, stampedPath?: string): HTMLElement {
  const root = document.documentElement;
  if (stampedPath !== undefined) root.setAttribute(PRERENDER_ATTR, stampedPath);
  // The script is a plain inline <script> with globals; running its source is the only way to test it as shipped.
  // eslint-disable-next-line typescript-eslint/no-implied-eval
  new Function('location', 'document', extractBootScript())({ pathname }, document);
  return root;
}

function isDisplayed(selector: string): boolean {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`${selector} missing`);
  return getComputedStyle(el).display !== 'none';
}

function resetRoot() {
  const root = document.documentElement;
  root.removeAttribute(BOOT_ATTR);
  root.removeAttribute(PRERENDER_ATTR);
  document.head.innerHTML = '';
  document.body.innerHTML = '';
}

beforeEach(resetRoot);
afterEach(resetRoot);

describe('index.html boot script', () => {
  it('keeps booting when the served HTML is the plain shell (no prerender stamp)', () => {
    expect(runBootScript('/admin/flags').hasAttribute(BOOT_ATTR)).toBe(false);
  });

  it('shows the landing snapshot straight away on / so signed-out visitors wait for nothing', () => {
    expect(runBootScript('/', '/').getAttribute(BOOT_ATTR)).toBe('static');
  });

  it.each(['/admin/flags', '/admin/feedback', '/create/image', '/assets', '/explore', '/profile'])(
    'hides the landing snapshot served as the SPA fallback for %s',
    (pathname) => {
      expect(runBootScript(pathname, '/').hasAttribute(BOOT_ATTR)).toBe(false);
    },
  );

  it('matches a marketing snapshot reached with a trailing slash', () => {
    expect(runBootScript('/pricing/', '/pricing').getAttribute(BOOT_ATTR)).toBe('static');
  });

  it('does not treat an unknown path as the snapshot path', () => {
    expect(runBootScript('/pricing-old', '/pricing').hasAttribute(BOOT_ATTR)).toBe(false);
  });
});

describe('index.html boot styles', () => {
  beforeEach(() => {
    document.head.innerHTML = `<style>${extractBootStyle()}</style>`;
    document.body.innerHTML = '<div id="boot-splash"></div><div id="app"><h1>Landing</h1></div>';
  });

  it('hides #app and shows the splash while booting', () => {
    expect(isDisplayed('#app')).toBe(false);
    expect(isDisplayed('#boot-splash')).toBe(true);
  });

  it('reveals #app and hides the splash once the app is booted', () => {
    markAppBooted();
    expect(isDisplayed('#app')).toBe(true);
    expect(isDisplayed('#boot-splash')).toBe(false);
  });
});

describe('mountWhenRouterReady', () => {
  it('keeps the splash until the initial navigation resolves, then mounts and reveals', async () => {
    let resolveReady: () => void = () => {
      throw new Error('isReady not called');
    };
    const router = { isReady: () => new Promise<void>((resolve) => (resolveReady = resolve)) };
    const app = { mount: vi.fn() };

    const booting = mountWhenRouterReady(app, router);
    await Promise.resolve();
    expect(app.mount).not.toHaveBeenCalled();
    expect(document.documentElement.hasAttribute(BOOT_ATTR)).toBe(false);

    resolveReady();
    await booting;
    expect(app.mount).toHaveBeenCalledWith('#app');
    expect(document.documentElement.getAttribute(BOOT_ATTR)).toBe(BOOT_STATE_READY);
  });

  it('marks booted only after mount, so the splash never uncovers an empty #app', async () => {
    const order: string[] = [];
    const app = {
      mount: vi.fn(() => {
        order.push(`mount:${document.documentElement.getAttribute(BOOT_ATTR) ?? 'booting'}`);
      }),
    };
    await mountWhenRouterReady(app, { isReady: () => Promise.resolve() });
    expect(order).toEqual(['mount:booting']);
  });

  it('still mounts and reveals the app when the initial navigation rejects', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = { mount: vi.fn() };

    await mountWhenRouterReady(app, { isReady: () => Promise.reject(new Error('guard failed')) });

    expect(app.mount).toHaveBeenCalledWith('#app');
    expect(document.documentElement.getAttribute(BOOT_ATTR)).toBe(BOOT_STATE_READY);
    expect(consoleError).toHaveBeenCalledWith(
      expect.stringContaining('boot-splash'),
      expect.stringContaining('initial navigation failed'),
      { error: expect.any(Error) },
    );
    consoleError.mockRestore();
  });
});
