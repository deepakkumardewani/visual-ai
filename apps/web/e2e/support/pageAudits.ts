/** In-page measurements for the sweep: motion, names and labels, contrast. */
import type { Locator, Page } from '@playwright/test';

type MotionWindow = Window & { __motion: string[] };

/**
 * Records every way an element can be moved or scaled over time: CSS transitions, CSS animations,
 * the Web Animations API and frame-by-frame inline styles (script tweens).
 */
export async function installMotionProbe(page: Page) {
  await page.addInitScript(() => {
    const MOVES = ['transform', 'translate', 'scale', 'rotate'];
    const INSTANT_MS = 1;
    const TWEEN_FRAMES = 3;
    const seen: string[] = [];
    (window as unknown as MotionWindow).__motion = seen;

    const nameOf = (el: Element) =>
      el.getAttribute('data-testid') ??
      `${el.tagName.toLowerCase()}.${String(el.getAttribute('class')).slice(0, 60)}`;
    const moves = (frames: object[]) =>
      MOVES.some((property) => {
        const values = frames.map((frame) => (frame as Record<string, unknown>)[property]);
        return new Set(values.filter((value) => value !== undefined)).size > 1;
      });
    const lasts = (animation: Animation) =>
      Number(animation.effect?.getComputedTiming().duration) > INSTANT_MS;
    const inspect = (event: Event, label: string) => {
      const el = event.target as Element;
      for (const animation of el.getAnimations()) {
        const frames = (animation.effect as KeyframeEffect).getKeyframes();
        if (lasts(animation) && moves(frames)) seen.push(`${label} ${nameOf(el)}`);
      }
    };
    document.addEventListener('transitionrun', (event) => inspect(event, 'transition'), true);
    document.addEventListener('animationstart', (event) => inspect(event, 'animation'), true);

    const animate = Reflect.get(Element.prototype, 'animate') as Element['animate'];
    Element.prototype.animate = function probed(this: Element, keyframes, options) {
      const animation = animate.call(this, keyframes, options);
      const frames = (animation.effect as KeyframeEffect).getKeyframes();
      if (lasts(animation) && moves(frames)) seen.push(`waapi ${nameOf(this)}`);
      return animation;
    };

    const written = new WeakMap<Element, Set<string>>();
    new MutationObserver((records) => {
      for (const record of records) {
        const el = record.target as HTMLElement;
        const value = MOVES.map((property) => el.style.getPropertyValue(property)).join('|');
        if (value === '|||') continue;
        const values = written.get(el) ?? new Set<string>();
        written.set(el, values.add(value));
        if (values.size === TWEEN_FRAMES) seen.push(`tween ${nameOf(el)}`);
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
  });
}

export const recordedMotion = (page: Page) =>
  page.evaluate(() => [...(window as unknown as MotionWindow).__motion]);

export interface NameAudit {
  scanned: number;
  problems: string[];
}

/**
 * The part of an accessibility audit that needs no rules engine: every control has a name, every
 * image has alt text, ids are unique and nothing focusable is hidden from assistive technology.
 */
export async function auditNames(page: Page): Promise<NameAudit> {
  return page.evaluate(() => {
    const CONTROLS =
      'button, a[href], input:not([type=hidden]), select, textarea, [contenteditable="true"],' +
      '[role=button], [role=tab], [role=slider], [role=switch], [role=checkbox], [role=radio],' +
      '[role=option], [role=combobox], [role=textbox], [role=menuitem], [tabindex="0"]';
    const describe = (el: Element) => el.outerHTML.slice(0, 160);
    const textOf = (el: Element): string =>
      [...el.childNodes]
        .map((node) => {
          if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
          if (!(node instanceof Element) || node.getAttribute('aria-hidden') === 'true') return '';
          return node.getAttribute('aria-label') ?? node.getAttribute('alt') ?? textOf(node);
        })
        .join('')
        .trim();
    const nameOf = (el: Element) => {
      const referenced = (el.getAttribute('aria-labelledby') ?? '')
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
        .join('');
      const labels = [...((el as HTMLInputElement).labels ?? [])].map(textOf).join('');
      const isField = el.matches('input, textarea, select, [contenteditable="true"]');
      return (
        referenced ||
        el.getAttribute('aria-label')?.trim() ||
        labels ||
        el.getAttribute('title')?.trim() ||
        (isField ? el.getAttribute('placeholder')?.trim() : textOf(el))
      );
    };
    const isRendered = (el: Element) => el.checkVisibility({ visibilityProperty: true });
    const controls = [...document.querySelectorAll(CONTROLS)].filter(isRendered);
    const problems = controls
      .filter((el) => !el.closest('[aria-hidden="true"], [inert]') && !nameOf(el))
      .map((el) => `no name: ${describe(el)}`);
    for (const el of controls) {
      const isFocusable = (el as HTMLElement).tabIndex >= 0 && !el.closest('[inert]');
      if (isFocusable && el.closest('[aria-hidden="true"]')) {
        problems.push(`focusable but hidden: ${describe(el)}`);
      }
    }
    for (const image of document.querySelectorAll('img:not([alt])')) {
      problems.push(`image without alt: ${describe(image)}`);
    }
    const ids = [...document.querySelectorAll('[id]')].map((el) => el.id).filter(Boolean);
    for (const id of new Set(ids.filter((value, index) => ids.indexOf(value) !== index))) {
      problems.push(`duplicate id: ${id}`);
    }
    return { scanned: controls.length, problems };
  });
}

export interface ContrastReading {
  text: string;
  ratio: number;
  required: number;
}

/**
 * WCAG contrast of every run of text and every placeholder under `root`, with the painted
 * backgrounds of all ancestors composited on a canvas so alpha and any colour space count.
 * Disabled controls are left out: WCAG exempts them.
 */
export async function readContrast(root: Locator): Promise<ContrastReading[]> {
  return root.evaluate((container) => {
    const context = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true,
    })!;
    const paint = (colors: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const color of ['#fff', ...colors]) {
        context.fillStyle = color;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const luminance = (channels: number[]) => {
      const [red, green, blue] = channels.map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const ratioOf = (el: Element, color: string) => {
      const layers: string[] = [];
      for (let node: Element | null = el; node; node = node.parentElement) {
        layers.unshift(getComputedStyle(node).backgroundColor);
      }
      const back = luminance(paint(layers));
      const front = luminance(paint([...layers, color]));
      return (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05);
    };
    const requiredFor = (style: CSSStyleDeclaration) => {
      const size = parseFloat(style.fontSize);
      return size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    };
    const readings: { text: string; ratio: number; required: number }[] = [];
    for (const el of [container, ...container.querySelectorAll('*')]) {
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      if (el.closest(':disabled, [aria-disabled="true"], .tw-sr-only, [aria-hidden="true"]')) {
        continue;
      }
      const style = getComputedStyle(el);
      const own = [...el.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent?.trim() ?? '')
        .join('');
      if (own) {
        const ratio = ratioOf(el, style.color);
        readings.push({ text: own.slice(0, 40), ratio, required: requiredFor(style) });
      }
      const placeholder = el.matches('input, textarea') ? el.getAttribute('placeholder') : null;
      if (placeholder && !(el as HTMLInputElement).value) {
        const ratio = ratioOf(el, getComputedStyle(el, '::placeholder').color);
        readings.push({ text: `placeholder ${placeholder.slice(0, 30)}`, ratio, required: 4.5 });
      }
    }
    return readings;
  });
}
