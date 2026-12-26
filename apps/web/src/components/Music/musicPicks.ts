/** Mood and genre picks for the Music composer (kept out of the SFCs so specs and the page share them). */

/** Swatch colour of a pick; each maps to a --tw-cover-* sleeve token. */
export type PickTint = 'copper' | 'gold' | 'ember' | 'umber';

export interface MusicPick {
  name: string;
  tint: PickTint;
}

export interface MusicPicks {
  moods: string[];
  genres: string[];
}

/** More than two directions per group pulls every model toward mush. */
export const MAX_PICKS_PER_GROUP = 2;
export const PICK_LIMIT_REASON = `Pick up to ${MAX_PICKS_PER_GROUP}. Remove one to choose another.`;

/** The API names a track after the first characters of its prompt. */
const TITLE_MAX_CHARS = 60;

export const MOODS: readonly MusicPick[] = [
  { name: 'Mellow', tint: 'copper' },
  { name: 'Nostalgic', tint: 'gold' },
  { name: 'Dreamy', tint: 'ember' },
  { name: 'Uplifting', tint: 'gold' },
  { name: 'Tense', tint: 'umber' },
  { name: 'Playful', tint: 'copper' },
];

/** The first five sit inline in the composer; the rest open from the genre popover. */
export const INLINE_GENRE_COUNT = 5;
export const GENRES: readonly MusicPick[] = [
  { name: 'Synthwave', tint: 'gold' },
  { name: 'Lo-fi hip hop', tint: 'copper' },
  { name: 'Ambient', tint: 'umber' },
  { name: 'Cinematic', tint: 'ember' },
  { name: 'Bossa nova', tint: 'gold' },
  { name: 'Hindustani classical', tint: 'copper' },
  { name: 'Jazz', tint: 'copper' },
  { name: 'Drum and bass', tint: 'ember' },
  { name: 'Dub', tint: 'gold' },
  { name: 'Folk', tint: 'gold' },
  { name: 'Orchestral', tint: 'umber' },
  { name: 'House', tint: 'gold' },
  { name: 'Chillwave', tint: 'copper' },
  { name: 'Trip hop', tint: 'umber' },
  { name: 'Techno', tint: 'ember' },
  { name: 'Funk', tint: 'copper' },
  { name: 'Soul', tint: 'ember' },
  { name: 'Reggae', tint: 'gold' },
  { name: 'Afrobeat', tint: 'copper' },
  { name: 'Blues', tint: 'umber' },
  { name: 'Acoustic', tint: 'gold' },
  { name: 'Post-rock', tint: 'umber' },
  { name: 'Trap', tint: 'ember' },
  { name: 'Piano solo', tint: 'gold' },
];

/** Adds or removes a pick; a full group is returned unchanged. */
export function togglePick(selected: readonly string[], name: string): string[] {
  if (selected.includes(name)) return selected.filter((item) => item !== name);
  if (selected.length >= MAX_PICKS_PER_GROUP) return [...selected];
  return [...selected, name];
}

/**
 * The prompt a run sends. No model has mood or genre inputs, so picks are appended as plain words
 * (appended, because the track title is cut from the start). No picks: exactly the typed prompt.
 */
export function composeMusicPrompt(prompt: string, picks: MusicPicks): string {
  const typed = prompt.trim();
  const words = [...picks.moods, ...picks.genres].map((name) => name.toLowerCase());
  if (!typed || !words.length) return typed;
  return `${typed.replace(/[.,;\s]+$/, '')}, ${words.join(', ')}`;
}

/** The title the finished track will carry. */
export function previewTitle(prompt: string): string {
  return prompt.trim().slice(0, TITLE_MAX_CHARS);
}

/** Drops stored picks that no longer exist, so an old draft cannot send unknown words. */
export function sanitizePicks(stored: Partial<MusicPicks>): MusicPicks {
  const known = (names: unknown, options: readonly MusicPick[]) =>
    options
      .map((option) => option.name)
      .filter((name) => Array.isArray(names) && names.includes(name))
      .slice(0, MAX_PICKS_PER_GROUP);
  return { moods: known(stored.moods, MOODS), genres: known(stored.genres, GENRES) };
}
