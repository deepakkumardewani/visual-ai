import { describe, expect, it } from 'vitest';

import {
  describeSound,
  fitsStyleTag,
  hasStyleTag,
  SONG_EXAMPLE_IDEAS,
  songDisabledReason,
  toggleStyleTag,
} from '@/components/Song/songPresets';

const STYLE_MAX = 300;
const LYRICS_MAX = 3000;
/** ", Duet" adds 6 characters, so 294 typed characters is the most that still takes it. */
const LONGEST_STYLE_TAKING_DUET = 294;

describe('hasStyleTag', () => {
  it('finds a tag as a whole phrase, ignoring case and spacing', () => {
    expect(hasStyleTag('moody,   duet  , slow', 'Duet')).toBe(true);
  });

  it('finds a tag that itself holds a comma', () => {
    expect(hasStyleTag('slow, Indie folk, warm', 'Indie folk, warm')).toBe(true);
  });

  it.each([
    ['Female vocal', 'Male vocal'],
    ['196 BPM', '96 BPM'],
    ['Duet of strangers', 'Duet'],
    ['', 'Duet'],
  ])('does not find a tag inside "%s" when looking for "%s"', (style, tag) => {
    expect(hasStyleTag(style, tag)).toBe(false);
  });
});

describe('toggleStyleTag', () => {
  it.each([
    ['', 'Duet'],
    ['warm vibes', 'warm vibes, Duet'],
    ['  warm vibes, ,  ', 'warm vibes, Duet'],
  ])('appends to "%s" keeping what was typed', (style, expected) => {
    expect(toggleStyleTag(style, 'Duet')).toBe(expected);
  });

  it.each([
    ['Duet', ''],
    ['Duet, slow', 'slow'],
    ['moody, Duet, slow', 'moody, slow'],
    ['slow, duet', 'slow'],
  ])('removes the tag from "%s"', (style, expected) => {
    expect(toggleStyleTag(style, 'Duet')).toBe(expected);
  });

  it('adds a tag that lands exactly on the limit', () => {
    const next = toggleStyleTag('a'.repeat(LONGEST_STYLE_TAKING_DUET), 'Duet');
    expect(next).toHaveLength(STYLE_MAX);
    expect(next.endsWith(', Duet')).toBe(true);
  });

  it('changes nothing when the tag would pass the limit', () => {
    const style = 'a'.repeat(LONGEST_STYLE_TAKING_DUET + 1);
    expect(toggleStyleTag(style, 'Duet')).toBe(style);
    expect(fitsStyleTag(style, 'Duet')).toBe(false);
  });

  it('still removes a tag from a style already at the limit', () => {
    const typed = 'a'.repeat(LONGEST_STYLE_TAKING_DUET);
    expect(toggleStyleTag(`${typed}, Duet`, 'Duet')).toBe(typed);
  });
});

describe('describeSound', () => {
  it.each([
    ['', ''],
    ['  dusty tape  ', 'dusty tape'],
    ['Duet, Female vocal', 'female vocal · duet'],
    ['Duet, dusty tape, Indie folk, warm', 'dusty tape · indie folk, warm · duet'],
    ['96 BPM', '96 BPM'],
  ])('reads "%s" as "%s"', (style, expected) => {
    expect(describeSound(style)).toBe(expected);
  });
});

describe('songDisabledReason', () => {
  const style = 'warm indie';
  const lyrics = 'ten letter';
  const STYLE_REASON = 'Describe the style in at least 10 characters.';
  const LYRICS_REASON = 'Write at least 10 characters of lyrics.';

  it('allows both fields at their minimum length', () => {
    expect(songDisabledReason(style, lyrics)).toBe('');
  });

  it('asks for a longer style first, not counting surrounding spaces', () => {
    expect(songDisabledReason('  warm indi  ', '')).toBe(STYLE_REASON);
  });

  it('asks for longer lyrics, not counting surrounding spaces', () => {
    expect(songDisabledReason(style, '  nine char  ')).toBe(LYRICS_REASON);
  });

  it('allows lyrics at the maximum and names the overrun one past it', () => {
    expect(songDisabledReason(style, 'a'.repeat(LYRICS_MAX))).toBe('');
    expect(songDisabledReason(style, 'a'.repeat(LYRICS_MAX + 1))).toBe(
      'Lyrics are over 3000 characters. Use Condense to shorten them.',
    );
  });
});

describe('SONG_EXAMPLE_IDEAS', () => {
  it.each(SONG_EXAMPLE_IDEAS)('$label can be generated as it is', ({ genre, mood, lyricsSeed }) => {
    expect(songDisabledReason(`${genre}, ${mood}`, lyricsSeed)).toBe('');
    expect(lyricsSeed).toContain('[Chorus]');
  });
});
