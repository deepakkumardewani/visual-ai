import { SONG_LYRICS_LIMITS, SONG_PROMPT_LIMITS } from '@visual-ai/shared';

import type { MusicPick } from '@/components/Music/musicPicks';

import type { LyricsSectionType } from '@/composables/useLyricsSections';

export interface SongExampleIdea {
  id: string;
  label: string;
  genre: string;
  mood: string;
  lyricsSeed: string;
}

/** Genre-led tags that open the Styles panel. */
const SONG_QUICK_STYLES: readonly MusicPick[] = [
  { name: 'Indie folk, warm', tint: 'copper' },
  { name: 'Synth-pop, dreamy', tint: 'gold' },
  { name: 'Lo-fi hip hop, mellow', tint: 'copper' },
  { name: 'Rock ballad, soaring', tint: 'ember' },
  { name: 'Jazz, smoky', tint: 'umber' },
  { name: 'Acoustic pop, hopeful', tint: 'gold' },
];

/** Every tag of the Styles panel. The first INLINE_STYLE_TAG_COUNT show at rest, search finds the rest. */
export const SONG_STYLE_TAGS: readonly MusicPick[] = [
  ...SONG_QUICK_STYLES,
  { name: 'Female vocal', tint: 'gold' },
  { name: '96 BPM', tint: 'ember' },
  { name: 'Male vocal', tint: 'umber' },
  { name: 'Duet', tint: 'copper' },
  { name: 'Choir harmonies', tint: 'gold' },
  { name: 'Breathy vocal', tint: 'copper' },
  { name: 'Fingerpicked guitar', tint: 'copper' },
  { name: 'Upright bass', tint: 'umber' },
  { name: 'Soft piano', tint: 'gold' },
  { name: 'String section', tint: 'ember' },
  { name: 'Brushed drums', tint: 'umber' },
  { name: 'Analog synths', tint: 'gold' },
  { name: 'Country, heartfelt', tint: 'copper' },
  { name: 'Neo-soul, laid back', tint: 'ember' },
  { name: 'Disco, bright', tint: 'gold' },
  { name: 'Punk, restless', tint: 'ember' },
  { name: '72 BPM', tint: 'umber' },
  { name: '120 BPM', tint: 'gold' },
];
export const INLINE_STYLE_TAG_COUNT = 8;

export const STYLE_LIMIT_REASON = `The style is at its ${SONG_PROMPT_LIMITS.max} character limit. Remove a tag to add another.`;

/** Margin-rule colour per section type, shared by the structure strip and the lyrics blocks. */
export const SECTION_RULE_CLASS: Record<LyricsSectionType, string> = {
  intro: 'tw-bg-cover-umber',
  verse: 'tw-bg-ink-faint',
  chorus: 'tw-bg-accent',
  bridge: 'tw-bg-gold',
  outro: 'tw-bg-cover-umber',
};
export const UNTYPED_RULE_CLASS = 'tw-bg-hairline';

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Position of a tag as a whole comma-separated phrase, or -1. Tags hold commas, so no splitting. */
function styleTagIndex(style: string, tag: string): number {
  const match = new RegExp(`(^|,)(\\s*)${escapeRegExp(tag)}(?=\\s*(,|$))`, 'i').exec(style);
  return match ? match.index + match[1].length + match[2].length : -1;
}

function removeStyleTag(style: string, tag: string): string {
  const index = styleTagIndex(style, tag);
  if (index === -1) return style;
  const before = style.slice(0, index).replace(/[,\s]+$/, '');
  const after = style.slice(index + tag.length).replace(/^[,\s]+/, '');
  return [before, after].filter(Boolean).join(', ');
}

function appendStyleTag(style: string, tag: string): string {
  const typed = style.trim().replace(/[,\s]+$/, '');
  return typed ? `${typed}, ${tag}` : tag;
}

export const hasStyleTag = (style: string, tag: string) => styleTagIndex(style, tag) !== -1;

export const fitsStyleTag = (style: string, tag: string) =>
  appendStyleTag(style, tag).length <= SONG_PROMPT_LIMITS.max;

/** Adds or removes a tag, keeping whatever was typed; a tag that would not fit changes nothing. */
export function toggleStyleTag(style: string, tag: string): string {
  if (hasStyleTag(style, tag)) return removeStyleTag(style, tag);
  return fitsStyleTag(style, tag) ? appendStyleTag(style, tag) : style;
}

/** One-line reading of the style: typed words first, then the tags in use. '' when empty. */
export function describeSound(style: string): string {
  const tags = SONG_STYLE_TAGS.map(({ name }) => name).filter((name) => hasStyleTag(style, name));
  const typed = tags.reduce(removeStyleTag, style).trim();
  const words = tags.map((name) => name.charAt(0).toLowerCase() + name.slice(1));
  return [typed, ...words].filter(Boolean).join(' · ');
}

export const SONG_EXAMPLE_IDEAS: readonly SongExampleIdea[] = [
  {
    id: 'road-trip',
    label: 'Road trip anthem',
    genre: 'Indie rock',
    mood: 'upbeat, windows down',
    lyricsSeed:
      '[Verse]\nMap folded on the dashboard, sun low on the glass\n[Chorus]\nKeep driving, keep driving, let the miles go past',
  },
  {
    id: 'rainy-night',
    label: 'Rainy night lullaby',
    genre: 'Lo-fi piano',
    mood: 'soft, sleepy',
    lyricsSeed:
      '[Verse]\nRain on the window, the city hums low\n[Chorus]\nClose your eyes now, let the quiet grow',
  },
  {
    id: 'birthday',
    label: 'Birthday song for a friend',
    genre: 'Acoustic pop',
    mood: 'joyful, singalong',
    lyricsSeed:
      '[Verse]\nAnother year around the sun, you wear it well\n[Chorus]\nHappy birthday to you, the best story I tell',
  },
];

const SONG_LYRICS_OVER_LIMIT_MESSAGE = `Lyrics are over ${SONG_LYRICS_LIMITS.max} characters. Use Condense to shorten them.`;

/** Why Generate is off, or '' when both fields are valid. */
export function songDisabledReason(promptText: string, lyricsText: string): string {
  if (promptText.trim().length < SONG_PROMPT_LIMITS.min) {
    return `Describe the style in at least ${SONG_PROMPT_LIMITS.min} characters.`;
  }
  if (lyricsText.trim().length < SONG_LYRICS_LIMITS.min) {
    return `Write at least ${SONG_LYRICS_LIMITS.min} characters of lyrics.`;
  }
  if (lyricsText.length > SONG_LYRICS_LIMITS.max) {
    return SONG_LYRICS_OVER_LIMIT_MESSAGE;
  }
  return '';
}
