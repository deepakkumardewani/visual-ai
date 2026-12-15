/**
 * Procedural cover art: the single source of sleeves for every surface (R98).
 * Pure and deterministic: a seed (asset id plus prompt, never the title, R80) always maps to the
 * same graphic motif (stripes, rings, a setting sun...) in flat, high-contrast warm fills, so the
 * sleeve still reads at 40px. No network, no randomness beyond the seed, no gradient washes.
 */

export type CoverKind = 'music' | 'song' | 'speech';

export type CoverMotif = 'bands' | 'rings' | 'sun' | 'arch' | 'dunes';

/** Four flat fills of one warm hue, spread in lightness so every motif keeps its contrast. */
export interface CoverPalette {
  base: string;
  deep: string;
  light: string;
  ink: string;
}

export interface CoverArt {
  motif: CoverMotif;
  palette: CoverPalette;
  /** Stripe angle for `bands`, in whole degrees. */
  angleDeg: number;
  /** Motif focus (ring centre, sun position) in the 0-100 viewBox. */
  x: number;
  y: number;
}

/** Base hues as RGB channels; mirrors --tw-cover-copper/gold/ember (light theme) in style.scss. */
const COVER_HUES_RGB = [
  [184, 112, 62], // copper
  [201, 168, 76], // gold
  [176, 78, 44], // ember
] as const;

/**
 * Shade recipe per fill, after the mockup's .cv variables: hue shift in degrees, then saturation
 * and lightness multipliers on the base. The lightness spread is what makes a motif legible small.
 */
const SHADES: Record<keyof CoverPalette, { hue: number; saturation: number; lightness: number }> = {
  base: { hue: 0, saturation: 1, lightness: 1 },
  deep: { hue: 16, saturation: 0.7, lightness: 0.42 },
  light: { hue: 22, saturation: 0.95, lightness: 1.3 },
  ink: { hue: -8, saturation: 0.55, lightness: 0.2 },
};

/** Motif pool per kind; every kind keeps at least three families so neighbours differ. */
const KIND_MOTIFS: Record<CoverKind, readonly CoverMotif[]> = {
  music: ['bands', 'rings', 'sun', 'dunes', 'arch'],
  song: ['sun', 'arch', 'bands', 'rings'],
  speech: ['rings', 'bands', 'dunes', 'arch'],
};

/** Per-seed hue shift stays small so every sleeve remains in the warm family. */
const MAX_HUE_OFFSET_DEG = 14;
/** Every fill is clamped into the warm band (red-orange to gold). */
const WARM_HUE_RANGE = { min: 2, max: 48 } as const;
const MAX_LIGHTNESS = 0.86;
const BAND_ANGLE_STEP_DEG = 15;
const BAND_ANGLE_STEPS = 24;
const FOCUS_RANGE = { min: 30, max: 70 } as const;
const ARTWORK_VIEWBOX = 100;
const ARTWORK_PX = 512;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const UINT32_RANGE = 4294967296;

/** The seed for a track: asset id plus prompt. Titles must never reach the seed. */
export function coverSeedOf(track: { id: string; prompt: string }): string {
  return `${track.id}\n${track.prompt}`;
}

export function hashSeed(seed: string): number {
  let hash = FNV_OFFSET;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

/** mulberry32: small seeded generator returning floats in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
  };
}

export function rgbToHsl([r, g, b]: readonly [number, number, number]): [number, number, number] {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness];
  const delta = max - min;
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue: number;
  if (max === rn) hue = (gn - bn) / delta + (gn < bn ? 6 : 0);
  else if (max === gn) hue = (bn - rn) / delta + 2;
  else hue = (rn - gn) / delta + 4;
  return [hue * 60, saturation, lightness];
}

function clamp(value: number, range: { min: number; max: number }): number {
  return Math.min(Math.max(value, range.min), range.max);
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function between(random: () => number, range: { min: number; max: number }): number {
  return range.min + random() * (range.max - range.min);
}

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)];
}

function paletteFor(base: readonly [number, number, number], offsetDeg: number): CoverPalette {
  const [hue, saturation, lightness] = rgbToHsl(base);
  const shade = ({ hue: shift, saturation: sMul, lightness: lMul }: (typeof SHADES)['base']) => {
    const h = clamp(hue + offsetDeg + shift, WARM_HUE_RANGE);
    const s = Math.min(saturation * sMul, 1);
    const l = Math.min(lightness * lMul, MAX_LIGHTNESS);
    return `hsl(${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`;
  };
  return {
    base: shade(SHADES.base),
    deep: shade(SHADES.deep),
    light: shade(SHADES.light),
    ink: shade(SHADES.ink),
  };
}

export function coverArtFor(seed: string, kind: CoverKind): CoverArt {
  const random = createRandom(hashSeed(seed));
  const motif = pick(random, KIND_MOTIFS[kind]);
  const palette = paletteFor(pick(random, COVER_HUES_RGB), (random() * 2 - 1) * MAX_HUE_OFFSET_DEG);
  const angleDeg = Math.floor(random() * BAND_ANGLE_STEPS) * BAND_ANGLE_STEP_DEG;
  return {
    motif,
    palette,
    angleDeg,
    x: round(between(random, FOCUS_RANGE)),
    y: round(between(random, FOCUS_RANGE)),
  };
}

const circle = (cx: number, cy: number, r: number, fill: string) =>
  `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(r)}" fill="${fill}"/>`;
const rect = (y: number, height: number, fill: string) =>
  `<rect x="0" y="${y}" width="${ARTWORK_VIEWBOX}" height="${height}" fill="${fill}"/>`;

/** Diagonal stripes: repeating base / ink / light / deep bands at the seeded angle. */
const BAND_PERIOD = 36;
const BAND_LAYERS = [
  { from: 14, width: 9, shade: 'ink' },
  { from: 23, width: 5, shade: 'light' },
  { from: 28, width: 8, shade: 'deep' },
] as const;
/** Stripe span that still covers the square once rotated about its centre. */
const BAND_SPAN = { start: -72, end: 172 } as const;

function bandsSvg({ palette, angleDeg }: CoverArt): string {
  const stripes: string[] = [];
  for (let start = BAND_SPAN.start; start < BAND_SPAN.end; start += BAND_PERIOD) {
    for (const layer of BAND_LAYERS) {
      stripes.push(
        `<rect x="${start + layer.from}" y="${BAND_SPAN.start}" width="${layer.width}" height="${BAND_SPAN.end - BAND_SPAN.start}" fill="${palette[layer.shade]}"/>`,
      );
    }
  }
  return `<g transform="rotate(${angleDeg} 50 50)">${stripes.join('')}</g>`;
}

/** Concentric rings around the seeded focus, painted outermost first so each covers the last. */
const RING_PERIOD = 16.5;
const RING_MAX_RADIUS = 115;
const RING_LAYERS = [
  { radius: 16.5, shade: 'light' },
  { radius: 14, shade: 'deep' },
  { radius: 9, shade: 'ink' },
  { radius: 6, shade: 'base' },
] as const;

function ringsSvg({ palette, x, y }: CoverArt): string {
  const circles: string[] = [];
  for (let k = Math.ceil(RING_MAX_RADIUS / RING_PERIOD); k >= 0; k -= 1) {
    for (const layer of RING_LAYERS) {
      circles.push(circle(x, y, k * RING_PERIOD + layer.radius, palette[layer.shade]));
    }
  }
  return circles.join('');
}

/** A sun setting behind horizon bands, after the mockup's .cv-sun. */
const SUN = { y: 46, r: 19 } as const;
const HORIZON_BANDS = [
  { y: 54, height: 8, shade: 'deep' },
  { y: 62, height: 8, shade: 'ink' },
  { y: 70, height: 10, shade: 'deep' },
  { y: 80, height: 20, shade: 'ink' },
] as const;

function sunSvg({ palette, x }: CoverArt): string {
  const bands = HORIZON_BANDS.map((band) => rect(band.y, band.height, palette[band.shade]));
  return circle(x, SUN.y, SUN.r, palette.light) + bands.join('');
}

/** Two arches meeting on a deep ground, after the mockup's .cv-arch. */
const ARCH = {
  upper: { dx: 24, cy: 0, r: 40 },
  lower: { dx: -22, cy: 100, r: 36, coreR: 14 },
} as const;

function archSvg({ palette, x }: CoverArt): string {
  const { upper, lower } = ARCH;
  return (
    rect(0, ARTWORK_VIEWBOX, palette.deep) +
    circle(x + upper.dx, upper.cy, upper.r, palette.base) +
    circle(x + lower.dx, lower.cy, lower.r, palette.light) +
    circle(x + lower.dx, lower.cy, lower.coreR, palette.ink)
  );
}

/** Dunes under a small sun, after the mockup's .cv-dunes. */
const DUNES = {
  sun: { cy: 30, r: 12 },
  near: { cx: 20, cy: 100, rx: 60, ry: 30 },
  far: { cx: 85, cy: 105, rx: 55, ry: 29 },
} as const;

const ellipse = (e: { cx: number; cy: number; rx: number; ry: number }, fill: string) =>
  `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" fill="${fill}"/>`;

function dunesSvg({ palette, x }: CoverArt): string {
  return (
    circle(x, DUNES.sun.cy, DUNES.sun.r, palette.light) +
    ellipse(DUNES.near, palette.deep) +
    ellipse(DUNES.far, palette.ink)
  );
}

const MOTIF_SVG: Record<CoverMotif, (art: CoverArt) => string> = {
  bands: bandsSvg,
  rings: ringsSvg,
  sun: sunSvg,
  arch: archSvg,
  dunes: dunesSvg,
};

/** The complete sleeve as SVG markup: base ground plus the motif, flat fills only. */
export function coverArtSvg(art: CoverArt): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ARTWORK_PX}" height="${ARTWORK_PX}" viewBox="0 0 ${ARTWORK_VIEWBOX} ${ARTWORK_VIEWBOX}">` +
    rect(0, ARTWORK_VIEWBOX, art.palette.base) +
    MOTIF_SVG[art.motif](art) +
    '</svg>'
  );
}

/** Inline SVG data URL of the sleeve: CoverArt, the player and Media Session all use this (no network). */
export function artworkDataUrl(seed: string, kind: CoverKind = 'music'): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(coverArtSvg(coverArtFor(seed, kind)))}`;
}
