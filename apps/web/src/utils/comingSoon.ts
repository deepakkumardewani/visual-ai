import {
  FEATURE_FLAGS,
  type FeatureFlagDefinition,
  type FeatureFlagGroup,
  type FeatureFlagKey,
} from '@visual-ai/shared';

export interface ComingSoonEntry {
  flagKey: FeatureFlagKey;
  label: string;
  tagline: string;
  group: FeatureFlagGroup;
}

/** One line of value copy per flagged surface. A flag without an entry here is never listed. */
const COMING_SOON_TAGLINES: Partial<Record<FeatureFlagKey, string>> = {
  song: 'Turn lyrics and a style into a finished song.',
  music: 'Compose instrumental tracks from a text prompt.',
  speech: 'Natural text-to-speech and voice cloning.',
  video: 'Generate short video clips from text or an image.',
  'image-watermark': 'Stamp your logo or text on any photo.',
  'video-watermark': 'Add your logo to a video clip.',
  autocaption: 'Add accurate captions to any video automatically.',
  sketch: 'Draw a rough sketch and watch it become an image.',
};

function toEntry(flag: FeatureFlagDefinition): ComingSoonEntry | null {
  const tagline = COMING_SOON_TAGLINES[flag.key];
  if (!tagline) return null;
  return { flagKey: flag.key, label: flag.label, tagline, group: flag.group };
}

/** Flagged surfaces that are currently OFF (and have copy), in registry order. */
export function comingSoonEntries(isEnabled: (key: FeatureFlagKey) => boolean): ComingSoonEntry[] {
  return FEATURE_FLAGS.filter((flag) => !isEnabled(flag.key)).flatMap((flag) => {
    const entry = toEntry(flag);
    return entry ? [entry] : [];
  });
}
