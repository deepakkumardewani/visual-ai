import type { ShortcutKeyToken } from '@visual-ai/shared';

interface KeyLabel {
  /** Glyph or short text shown on the keycap. */
  display: string;
  /** Spoken name for screen readers. */
  spoken: string;
}

// U+FE0E forces the text glyph; without it macOS paints the return arrow as a blue emoji.
const TEXT_PRESENTATION = '\uFE0E';
const APPLE_PLATFORM_PATTERN = /mac|iphone|ipad|ipod/i;

const APPLE_LABELS: Readonly<Record<ShortcutKeyToken, KeyLabel>> = {
  mod: { display: '⌘', spoken: 'Command' },
  shift: { display: '⇧', spoken: 'Shift' },
  enter: { display: `↩${TEXT_PRESENTATION}`, spoken: 'Return' },
  escape: { display: 'Esc', spoken: 'Escape' },
  left: { display: '←', spoken: 'Left arrow' },
  right: { display: '→', spoken: 'Right arrow' },
  space: { display: 'Space', spoken: 'Space' },
};

const OTHER_LABELS: Readonly<Record<ShortcutKeyToken, KeyLabel>> = {
  ...APPLE_LABELS,
  mod: { display: 'Ctrl', spoken: 'Control' },
  shift: { display: 'Shift', spoken: 'Shift' },
  enter: { display: 'Enter', spoken: 'Enter' },
};

interface NavigatorLike {
  userAgentData?: { platform?: string };
  platform?: string;
}

/** Non-Apple is the default, which is also what server rendering and unknown platforms get. */
export function isApplePlatform(nav: NavigatorLike | undefined = globalThis.navigator): boolean {
  const platform = nav?.userAgentData?.platform || nav?.platform || '';
  return APPLE_PLATFORM_PATTERN.test(platform);
}

function labelFor(part: string, apple: boolean): KeyLabel {
  const labels = apple ? APPLE_LABELS : OTHER_LABELS;
  if (Object.hasOwn(labels, part)) return labels[part as ShortcutKeyToken];
  return { display: part, spoken: part };
}

/** Keycap text per key part, e.g. ['⌘', '⇧', 'Z'] on macOS or ['Ctrl', 'Shift', 'Z'] elsewhere. */
export function formatKeyParts(keys: readonly string[], apple: boolean): string[] {
  return keys.map((part) => labelFor(part, apple).display);
}

/** Screen-reader phrase, e.g. "Command plus Enter". */
export function describeKeyParts(keys: readonly string[], apple: boolean): string {
  return keys.map((part) => labelFor(part, apple).spoken).join(' plus ');
}
