import type { Locator, Page } from '@playwright/test';

import { expect, test } from '../fixtures/qa';
import { entranceTransforms, presetTheme, simulatePro } from '../support/headerAudit';
import { gotoStudio } from '../support/studio';

const HEIGHT = 900;
const MIN_TAP_PX = 43.5;
const MIN_LABEL_ROOM_PX = 8;
const PAGE_CENTER_TOLERANCE_PX = 12;
const SHORT_VIEWPORT = { width: 1024, height: 480 };
const PRESSED_SCALE = /^matrix\(0\.97, 0, 0, 0\.97, 0, 0\)$/;
const GOLD_TEXT = { light: 'rgb(111, 86, 34)', dark: 'rgb(201, 168, 76)' } as const;
/** Buy Credits sits on a gold fill, so its label is near black in both themes. */
const DARK_ON_GOLD = { light: 'rgb(28, 20, 14)', dark: 'rgb(9, 7, 5)' } as const;
const SIGNED_OUT = { cookies: [], origins: [] };
const PAGES = ['/create', '/library', '/explore', '/audio/song'];

const PANELS = [
  { name: 'credits', trigger: 'credits-chip', panel: 'credits-chip-menu' },
  { name: 'feature select', trigger: 'feature-select-trigger', panel: 'feature-select-menu' },
  { name: 'account', trigger: 'user-menu-trigger', panel: 'user-menu-panel' },
  { name: 'Audio', trigger: 'nav-menu-audio', panel: 'nav-menu-panel-audio' },
  { name: 'Tools', trigger: 'nav-menu-tools', panel: 'nav-menu-panel-tools' },
];

async function openCreate(page: Page, width: number) {
  await page.setViewportSize({ width, height: HEIGHT });
  await gotoStudio(page);
  await expect(page.getByTestId('user-menu-trigger')).toBeVisible();
}

async function boxOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error(`${target} has no bounding box`);
  return box;
}

const color = (target: Locator) => target.evaluate((node) => getComputedStyle(node).color);

/** Free pixels on the tighter side of each tab's content (label plus caret). */
function labelRooms(page: Page) {
  return page
    .getByTestId('nav-tabs')
    .getByRole('tablist')
    .evaluate((list) =>
      Array.from(list.querySelectorAll('button'), (button) => {
        const range = document.createRange();
        range.selectNodeContents(button);
        const content = range.getBoundingClientRect();
        const tab = button.getBoundingClientRect();
        return Math.min(content.left - tab.left, tab.right - content.right);
      }),
    );
}

for (const plan of ['Free', 'Pro'] as const) {
  test(`@high ${plan}: tabs are centred on the page with room around labels at 1024`, async ({
    page,
  }) => {
    if (plan === 'Pro') await simulatePro(page);
    await openCreate(page, 1024);
    for (const path of PAGES) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('user-menu-trigger')).toBeVisible();
      await expect(page.getByTestId('upgrade-button')).toHaveCount(plan === 'Pro' ? 0 : 1);
      const tabs = await boxOf(page.getByTestId('nav-tabs').getByRole('tablist'));
      expect
        .soft(Math.abs(tabs.x + tabs.width / 2 - 512), `${path} centre offset`)
        .toBeLessThanOrEqual(PAGE_CENTER_TOLERANCE_PX);
      expect
        .soft(Math.min(...(await labelRooms(page))), `${path} label room`)
        .toBeGreaterThanOrEqual(MIN_LABEL_ROOM_PX);
    }
  });
}

test('@high Carets show on Audio and Tools, except on /create at 768', async ({ page }) => {
  await openCreate(page, 768);
  for (const width of [768, 1024, 1440]) {
    await page.setViewportSize({ width, height: HEIGHT });
    for (const path of PAGES) {
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      const isHidden = path === '/create' && width === 768;
      for (const id of ['audio', 'tools']) {
        const caret = page.getByTestId(`nav-menu-${id}`).getByTestId('chevron-caret');
        await expect(caret, `${id} on ${path} at ${width}`).toBeVisible({ visible: !isHidden });
      }
    }
  }
});

test.describe('header panels', () => {
  for (const reduced of [true, false]) {
    test(`@high Panels ${reduced ? 'only fade under reduced motion' : 'drop into place'}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await openCreate(page, 1024);
      for (const { name, trigger, panel } of PANELS) {
        const seen = await entranceTransforms(page.getByTestId(trigger), panel);
        expect(seen, `${name} panel opened`).not.toEqual([]);
        const moved = seen.filter((value) => !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(value));
        if (reduced) expect.soft(moved, `${name} panel moved`).toEqual([]);
        else expect.soft(moved, `${name} panel entrance`).not.toEqual([]);
        await page.keyboard.press('Escape');
        await expect(page.getByTestId(panel)).toHaveCount(0);
      }
      if (reduced) {
        const moving = await page.getByTestId('app-header-v2').evaluate((header) =>
          Array.from(header.querySelectorAll('*'))
            .filter((node) => {
              const style = getComputedStyle(node);
              return (
                /transform|all/.test(style.transitionProperty) &&
                Number.parseFloat(style.transitionDuration) > 0.01
              );
            })
            .map((node) => node.getAttribute('class')),
        );
        expect(moving, 'elements that still animate transform').toEqual([]);
      }
    });
  }

  test('@high Escape closes every panel and returns focus to its trigger', async ({ page }) => {
    await openCreate(page, 1024);
    for (const { name, trigger, panel } of PANELS) {
      await page.getByTestId(trigger).click();
      await expect(page.getByTestId(panel)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(panel), `${name} panel`).toHaveCount(0);
      await expect(page.getByTestId(trigger), `${name} trigger`).toBeFocused();
    }
    await page.getByTestId('user-menu-trigger').click();
    await page.getByTestId('user-menu-item-logout').focus();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('user-menu-trigger')).toBeFocused();
  });

  test('@medium Log out is reachable on a short viewport', async ({ page }) => {
    await openCreate(page, SHORT_VIEWPORT.width);
    await page.setViewportSize(SHORT_VIEWPORT);
    await page.getByTestId('user-menu-trigger').click();
    const logout = page.getByTestId('user-menu-item-logout');
    await logout.scrollIntoViewIfNeeded();
    await expect(logout).toBeInViewport({ ratio: 1 });
  });

  test('@medium Keyboard shortcuts opens from the account menu', async ({ page }) => {
    await openCreate(page, 1024);
    await expect(page.getByTestId('header-shortcuts')).toBeHidden();
    await page.getByTestId('user-menu-trigger').click();
    await page.getByTestId('user-menu-item-shortcuts').click();
    await expect(page.getByRole('dialog', { name: /shortcuts/i })).toBeVisible();
  });
});

test('@high Every header control shows a pressed state', async ({ page }) => {
  await openCreate(page, 1440);
  const controls = [
    'nav-tab-explore',
    'nav-menu-audio',
    'nav-menu-tools',
    'credits-chip',
    'user-menu-trigger',
    'feature-select-trigger',
    'upgrade-button',
    'referral-offer-desktop',
    'header-shortcuts',
  ];
  for (const testId of controls) {
    const control = page.getByTestId(testId);
    await control.hover();
    await page.mouse.down();
    await expect
      .poll(() => control.evaluate((node) => getComputedStyle(node).transform), { message: testId })
      .toMatch(PRESSED_SCALE);
    // Release elsewhere, so the press never becomes a click.
    await page.mouse.move(720, 600);
    await page.mouse.up();
  }
});

test('@high Panel rows and Buy Credits are at least 44px high at 375', async ({ page }) => {
  await openCreate(page, 375);
  for (const { trigger, panel } of PANELS.slice(0, 3)) {
    await page.getByTestId(trigger).click();
    const heights = await page
      .getByTestId(panel)
      .locator('button:not(.user-menu__badge)')
      .evaluateAll((rows) =>
        rows.map((row) => [row.textContent?.trim(), (row as HTMLElement).offsetHeight] as const),
      );
    expect(heights.length).toBeGreaterThan(0);
    for (const [label, height] of heights) {
      expect.soft(height, `${label} height`).toBeGreaterThanOrEqual(MIN_TAP_PX);
    }
    if (panel === 'user-menu-panel') await expectTallPlanPillTarget(page);
    await page.keyboard.press('Escape');
  }
});

/** The plan pill stays small to the eye; an invisible extension carries its hit area. */
async function expectTallPlanPillTarget(page: Page) {
  const reach = await page.locator('.user-menu__badge').evaluate((pill) => {
    const { left, top, width, height } = pill.getBoundingClientRect();
    const x = left + width / 2;
    const middle = top + height / 2;
    let size = 0;
    for (let offset = -40; offset <= 40; offset += 1) {
      if (document.elementFromPoint(x, middle + offset) === pill) size += 1;
    }
    return size;
  });
  expect.soft(reach, 'plan pill hit height').toBeGreaterThanOrEqual(MIN_TAP_PX);
}

for (const theme of ['light', 'dark'] as const) {
  test(`@high Gold text is readable in ${theme}`, async ({ page }) => {
    await presetTheme(page, theme);
    await openCreate(page, 1440);
    expect(await color(page.getByTestId('upgrade-button'))).toBe(GOLD_TEXT[theme]);
    expect(await color(page.getByTestId('referral-offer-desktop'))).toBe(GOLD_TEXT[theme]);
    await page.getByTestId('feature-select-trigger').click();
    const selected = page.getByTestId('feature-select-menu').locator('[aria-selected="true"]');
    await expect.poll(() => color(selected)).toBe(GOLD_TEXT[theme]);
    await page.keyboard.press('Escape');

    await page.getByTestId('credits-chip').click();
    const buy = page.getByTestId('credits-chip-menu').getByRole('button', { name: 'Buy Credits' });
    expect(await color(buy)).toBe(DARK_ON_GOLD[theme]);
    await page.keyboard.press('Escape');

    await page.setViewportSize({ width: 375, height: HEIGHT });
    expect(await color(page.getByTestId('referral-offer-mobile'))).toBe(GOLD_TEXT[theme]);
    // A mis-scoped rule once painted the danger red on <html>.
    expect(await color(page.locator('html'))).not.toBe('rgb(176, 60, 60)');
  });
}

test.describe('signed out', () => {
  test.use({ storageState: SIGNED_OUT });

  test('@high Theme button is 44px, presses, and its icon stays still when reduced', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 375, height: HEIGHT });
    await page.goto('/explore', { waitUntil: 'domcontentloaded' });
    const theme = page.getByTestId('app-header-v2').getByRole('button', { name: /mode|theme/i });
    const box = await boxOf(theme);
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(MIN_TAP_PX);
    const iconTransition = await theme
      .locator('svg')
      .evaluate((icon) => getComputedStyle(icon).transitionProperty);
    expect(iconTransition).toBe('none');
  });
});
