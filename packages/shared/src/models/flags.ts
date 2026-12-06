/** Admin dashboard sections, in display order. */
export const FEATURE_FLAG_GROUPS = ['studio', 'tool'] as const;
export type FeatureFlagGroup = (typeof FEATURE_FLAG_GROUPS)[number];

/**
 * Single source of truth for feature flags. To add a flag: append one entry here,
 * then wrap the API route (requireFlag) and the web surface (route meta.flag / useFlag).
 * Seeding creates the DB row as OFF on the next API boot. `path` is the surface the flag gates,
 * linked from the admin dashboard.
 */
export const FEATURE_FLAGS = [
  {
    key: 'song',
    label: 'Song studio',
    description: 'Song generation with lyrics.',
    group: 'studio',
    path: '/audio/song',
    default: false,
  },
  {
    key: 'music',
    label: 'Music studio',
    description: 'Instrumental music generation.',
    group: 'studio',
    path: '/audio/music',
    default: false,
  },
  {
    key: 'speech',
    label: 'Speech studio',
    description: 'Text-to-speech and voice cloning.',
    group: 'studio',
    path: '/audio/speech',
    default: false,
  },
  {
    key: 'video',
    label: 'Video studio',
    description: 'Video generation.',
    group: 'studio',
    path: '/video',
    default: false,
  },
  {
    key: 'image-watermark',
    label: 'Image watermark tool',
    description: 'Add a logo or text watermark to images.',
    group: 'tool',
    path: '/tools/image-watermark',
    default: false,
  },
  {
    key: 'video-watermark',
    label: 'Video watermark tool',
    description: 'Add a logo watermark to videos.',
    group: 'tool',
    path: '/tools/video-watermark',
    default: false,
  },
  {
    key: 'autocaption',
    label: 'Autocaption tool',
    description: 'Automatic video captions.',
    group: 'tool',
    path: '/tools/autocaption',
    default: false,
  },
  {
    key: 'sketch',
    label: 'Sketch to image tool',
    description: 'Sketch canvas to image.',
    group: 'tool',
    path: '/tools/sketch',
    default: false,
  },
] as const;

export type FeatureFlagKey = (typeof FEATURE_FLAGS)[number]['key'];
export type FeatureFlagDefinition = (typeof FEATURE_FLAGS)[number];

export const FEATURE_FLAG_KEYS: readonly FeatureFlagKey[] = FEATURE_FLAGS.map((flag) => flag.key);

export function isFeatureFlagKey(value: unknown): value is FeatureFlagKey {
  return typeof value === 'string' && (FEATURE_FLAG_KEYS as readonly string[]).includes(value);
}

/**
 * Optional `source` on POST /generate/image, sent by flagged surfaces that reuse plain image
 * generation (the sketch tool), so the API can 404 them while their flag is OFF.
 */
export const GENERATION_SOURCE = { SKETCH: 'sketch' } as const;
export type GenerationSource = (typeof GENERATION_SOURCE)[keyof typeof GENERATION_SOURCE];

export const GENERATION_SOURCE_FLAG: Readonly<Record<GenerationSource, FeatureFlagKey>> = {
  [GENERATION_SOURCE.SKETCH]: 'sketch',
};

export function isGenerationSource(value: unknown): value is GenerationSource {
  return typeof value === 'string' && Object.hasOwn(GENERATION_SOURCE_FLAG, value);
}

/** GET /flags: enabled state of every registry flag. */
export type FlagStates = Record<FeatureFlagKey, boolean>;

export interface FlagsResponse {
  flags: FlagStates;
}

/** One row of the admin dashboard. Stale rows exist in the DB but no longer in the registry. */
export interface AdminFlagDto {
  key: string;
  label: string;
  description: string;
  /** Dashboard section; null for stale rows. */
  group: FeatureFlagGroup | null;
  /** In-app route of the gated surface; null for stale rows. */
  path: string | null;
  enabled: boolean;
  stale: boolean;
  /** ISO timestamp of the last change (or of seeding); null if unknown. */
  updatedAt: string | null;
  /** Clerk user id of the last admin to toggle it; null while still at the seeded value. */
  updatedBy: string | null;
}

export interface AdminFlagsResponse {
  flags: AdminFlagDto[];
}

export interface AdminFlagResponse {
  flag: AdminFlagDto;
}
