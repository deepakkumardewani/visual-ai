/**
 * Warm atelier avatar fills — copper / gold family from the design system.
 * Same seed always maps to the same swatch (stable, not Math.random).
 */
export const AUTHOR_AVATAR_PALETTE = [
  '#C98A5A', // accent copper
  '#D9996A', // accent hover
  '#C9A84C', // gold
  '#9E7D35', // gold muted
  '#D29467', // copper eyebrow
  '#B87A4A', // deeper copper
  '#A89040', // olive gold
  '#E0A878', // soft copper
] as const;

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/** Deterministic palette color for a user id / author name. */
export function getAuthorAvatarColor(seed: string): string {
  const key = seed.trim() || 'creator';
  const index = hashSeed(key) % AUTHOR_AVATAR_PALETTE.length;
  return AUTHOR_AVATAR_PALETTE[index];
}

/** Shown when a creation has no author name (older rows, deleted accounts). */
export const AUTHOR_FALLBACK_NAME = 'Creator';

const MAX_INITIALS = 2;

function nameParts(name: string | null | undefined): string[] {
  return (name ?? '').trim().split(/\s+/).filter(Boolean);
}

/** The author's name, or the neutral fallback when it is missing or blank. */
export function getAuthorDisplayName(name: string | null | undefined): string {
  return nameParts(name).join(' ') || AUTHOR_FALLBACK_NAME;
}

/**
 * "Ada Lovelace" → "AL", "ada" → "AD". Empty when there is no name, so the avatar can show an
 * icon instead of a made-up letter.
 */
export function getAuthorInitials(name: string | null | undefined): string {
  const parts = nameParts(name);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, MAX_INITIALS).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
