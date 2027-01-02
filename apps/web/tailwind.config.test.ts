import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import config from './tailwind.config.js';
import semanticColorPlugin from './tailwind.semantic-plugin.js';

/** Resolved from this file, so the run does not depend on the directory it was started in. */
const APP_DIR = dirname(fileURLToPath(import.meta.url));

describe('tailwind design tokens', () => {
  const configPath = resolve(APP_DIR, 'tailwind.config.js');
  const pluginPath = resolve(APP_DIR, 'tailwind.semantic-plugin.js');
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
    'gradient-gold',
    'gold-glow',
    'out-expo',
  ];

  const semanticTokens = [
    '--tw-canvas',
    '--tw-surface-1',
    '--tw-ink-primary',
    '--tw-on-accent',
    "error: '--tw-danger'",
    "'accent-text': '--tw-accent-text'",
  ];

  it.each(requiredTokens)('includes %s token definitions', (token) => {
    expect(configSource).toContain(token);
  });

  it.each(semanticTokens)('semantic plugin defines %s', (token) => {
    expect(pluginSource).toContain(token);
  });

  it('resolves the subtle accent fill and the fast duration', () => {
    // The config is typed as Tailwind's loose `Config`; this is the slice the test reads.
    const { colors, transitionDuration } = config.theme?.extend as {
      colors: { accent: { subtle: string } };
      transitionDuration: { fast: string };
    };

    expect(colors.accent.subtle).toBe('rgba(201, 138, 90, 0.1)');
    expect(transitionDuration.fast).toBe('150ms');
  });

  it('semantic plugin generates canvas background and secondary ink utilities', () => {
    const utilities: Record<string, unknown> = {};
    semanticColorPlugin.handler({
      addBase: () => {},
      addUtilities: (added: Record<string, unknown>) => Object.assign(utilities, added),
    } as unknown as Parameters<typeof semanticColorPlugin.handler>[0]);

    expect(utilities['.bg-canvas']).toMatchObject({
      backgroundColor: 'rgb(var(--tw-canvas) / var(--tw-bg-opacity, 1))',
    });
    expect(utilities['.text-ink-secondary']).toMatchObject({
      color: 'rgb(var(--tw-ink-secondary) / var(--tw-text-opacity, 1))',
    });
  });

  describe('light text contrast (R72)', () => {
    const AA_SMALL_TEXT = 4.5;
    const NOW_PLAYING_TINT = 0.15;
    const GOLD_RGB = [201, 168, 76];
    const GOLD_TINTS = [0, 0.1, 0.15, 0.2, 0.25];
    const styleSource = readFileSync(resolve(APP_DIR, 'src/style.scss'), 'utf8');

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

    it.each(['canvas', 'surface-1', 'surface-2'])(
      'keeps media-route muted text at AA on %s',
      (surface) => {
        const scoped = /\[data-media-surface\][^{]*\{\s*--tw-ink-muted: (\d+) (\d+) (\d+);/.exec(
          styleSource,
        );
        const muted = (scoped ?? []).slice(1).map(Number);

        expect(muted).toHaveLength(3);
        expect(contrast(muted, channels(surface))).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
      },
    );

    it.each(['canvas', 'surface-1', 'surface-2'])(
      'keeps gold text at AA on %s, plain and on every gold tint up to the 25% hover',
      (surface) => {
        const base = channels(surface);
        for (const tint of GOLD_TINTS) {
          const tinted = GOLD_RGB.map(
            (channel, index) => channel * tint + (base[index] ?? 0) * (1 - tint),
          );
          expect(contrast(channels('gold-text'), tinted)).toBeGreaterThanOrEqual(AA_SMALL_TEXT);
        }
      },
    );

    it('keeps untinted gold text at AA on surface-3', () => {
      expect(contrast(channels('gold-text'), channels('surface-3'))).toBeGreaterThanOrEqual(
        AA_SMALL_TEXT,
      );
    });

    it('keeps secondary ink (the Free pill) at AA on surface-3', () => {
      expect(contrast(channels('ink-secondary'), channels('surface-3'))).toBeGreaterThanOrEqual(
        AA_SMALL_TEXT,
      );
    });

    it('leaves dark gold text at the brand gold', () => {
      expect(styleSource).toContain(`--tw-gold-text: ${GOLD_RGB.join(' ')};`);
    });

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

describe('shadow tokens', () => {
  const configSource = readFileSync(resolve(APP_DIR, 'tailwind.config.js'), 'utf8');

  it.each(['elevated', 'float'])(
    'keeps the original %s shadow wherever the media override is absent',
    (name) => {
      expect(configSource).toContain(
        `${name}: 'var(--tw-shadow-${name}, 0 8px 40px rgba(0,0,0,0.55))'`,
      );
    },
  );
});
