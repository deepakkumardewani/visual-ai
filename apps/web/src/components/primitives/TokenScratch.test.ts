import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import TokenScratch from '@/components/primitives/TokenScratch.vue';

const WCAG_AA_TEXT_RATIO = 4.5;
// Read from disk: vite's css pipeline would transform a ?raw import of the scss.
const styleSource = readFileSync(resolve(__dirname, '../../style.scss'), 'utf8');

/** The `{ ... }` body of a top-level theme block, as a map of its --tw-* declarations. */
function themeVars(selector: string): Record<string, string> {
  const start = styleSource.indexOf(`\n${selector} {`);
  const block = styleSource.slice(start, styleSource.indexOf('\n}', start));
  return Object.fromEntries(
    [...block.matchAll(/^\s*(--tw-[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value]),
  );
}

function channelsOf(vars: Record<string, string>, name: string): number[] {
  const value = vars[name] ?? '';
  const alias = /^var\((--tw-[\w-]+)\)$/.exec(value);
  return alias ? channelsOf(vars, alias[1]) : value.split(' ').map(Number);
}

function luminance(channels: number[]): number {
  const [r, g, b] = channels.map((channel) => {
    const ratio = channel / 255;
    return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('TokenScratch', () => {
  it('mounts and exposes token verification surface', () => {
    const wrapper = mount(TokenScratch);
    const root = wrapper.get('[data-testid="token-scratch"]');

    expect(root.classes().join(' ')).toContain('tw-bg-canvas');
    expect(root.classes().join(' ')).toContain('tw-text-ink-primary');
    expect(wrapper.text()).toContain('Surface 1');
    expect(wrapper.text()).toContain('Gold');
    expect(wrapper.text()).toContain('Gold muted');
  });
});

describe('on-accent token', () => {
  it.each([
    ['light', ':root'],
    ['dark', '.tw-dark'],
  ])('on-accent text is readable on copper in %s', (_theme, selector) => {
    const vars = themeVars(selector);
    const [lighter, darker] = [
      luminance(channelsOf(vars, '--tw-accent')),
      luminance(channelsOf(vars, '--tw-on-accent')),
    ].sort((a, b) => b - a);
    expect((lighter + 0.05) / (darker + 0.05)).toBeGreaterThanOrEqual(WCAG_AA_TEXT_RATIO);
  });
});
