import type { Locator } from '@playwright/test';

/** The model picker's limit for blank space in either pane (redesign requirement R86). */
export const MAX_BAND_PX = 24;

/**
 * The tallest vertical stretch of a scrolling pane with nothing painted in it, including the space
 * after the last content. Text, icons, buttons, filled or ringed boxes and divider lines count as
 * content.
 */
export const tallestBand = (locator: Locator) =>
  locator.evaluate((pane) => {
    const origin = pane.getBoundingClientRect().top - pane.scrollTop;
    const spans: [number, number][] = [];
    const add = (top: number, bottom: number) => spans.push([top - origin, bottom - origin]);

    for (const el of Array.from(pane.querySelectorAll('*'))) {
      const box = el.getBoundingClientRect();
      if (box.width <= 1 || box.height <= 1) continue;
      const style = getComputedStyle(el);
      const painted =
        el.matches('img, svg, button') ||
        style.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        style.boxShadow !== 'none';
      if (painted) add(box.top, box.bottom);
      if (parseFloat(style.borderTopWidth) > 0) add(box.top, box.top + 1);
    }
    const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of Array.from(range.getClientRects())) {
        if (rect.width > 1) add(rect.top, rect.bottom);
      }
    }

    spans.sort((a, b) => a[0] - b[0]);
    let covered = 0;
    let tallest = 0;
    for (const [top, bottom] of spans) {
      tallest = Math.max(tallest, top - covered);
      covered = Math.max(covered, bottom);
    }
    return Math.round(Math.max(tallest, pane.scrollHeight - covered));
  });
