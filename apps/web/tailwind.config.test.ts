import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

describe('tailwind design tokens', () => {
  const configPath = resolve(process.cwd(), 'tailwind.config.js');
  const pluginPath = resolve(process.cwd(), 'tailwind.semantic-plugin.js');
  const configSource = readFileSync(configPath, 'utf8');
  const pluginSource = readFileSync(pluginPath, 'utf8');

  const requiredTokens = [
    'semanticColorPlugin',
    'accent',
    'gold',
    'borderRadius',
    'boxShadow',
    'transitionDuration',
    'transitionTimingFunction',
    'backgroundImage',
    'accent-subtle',
    'gradient-gold',
    'gold-glow',
    'duration-fast',
    'out-expo',
  ];

  const semanticTokens = [
    '--tw-canvas',
    '--tw-surface-1',
    '--tw-ink-primary',
    '--tw-on-accent',
    'bg-canvas',
    "error: '--tw-danger'",
    "'accent-text': '--tw-accent-text'",
  ];

  it.each(requiredTokens)('includes %s token definitions', (token) => {
    expect(configSource).toContain(token);
  });

  it.each(semanticTokens)('semantic plugin defines %s', (token) => {
    expect(pluginSource).toContain(token);
  });

  describe('light accent text contrast (R72)', () => {
    const AA_SMALL_TEXT = 4.5;
    const NOW_PLAYING_TINT = 0.15;
    const styleSource = readFileSync(resolve(process.cwd(), 'src/style.scss'), 'utf8');

    /** First match is the light `:root` value; the dark block comes later in the file. */
    const channels = (name: string) => {
      const match = new RegExp(`--tw-${name}: (\\d+) (\\d+) (\\d+);`).exec(styleSource);
      if (!match) throw new Error(`--tw-${name} is not defined as RGB channels`);
      return match.slice(1).map(Number);
    };
    const luminance = (rgb: number[]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((channel) => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    /** Dark text on a lighter surface. */
    const contrast = (text: number[], surface: number[]) =>
      (luminance(surface) + 0.05) / (luminance(text) + 0.05);

    it.each(['canvas', 'surface-1'])('passes AA on %s, plain and tinted', (surface) => {
      const base = channels(surface);
      const tinted = channels('accent').map(
        (channel, index) =>
          channel * NOW_PLAYING_TINT + (base[index] ?? 0) * (1 - NOW_PLAYING_TINT),
      );
      expect(contrast(channels('accent-text'), base)).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
      expect(contrast(channels('accent-text'), tinted)).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
    });
  });
});
