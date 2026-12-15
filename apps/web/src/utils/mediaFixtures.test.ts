import { describe, expect, it } from 'vitest';
import { coverSeedOf } from '@/utils/coverArt';
import { MEDIA_FIXTURE_TRACKS } from '@/utils/mediaFixtures';

describe('MEDIA_FIXTURE_TRACKS', () => {
  it('contains the named tracks with fixed ids and prompts (R98)', () => {
    const monsoon = MEDIA_FIXTURE_TRACKS.find((t) => t.title === 'Monsoon over Pune');
    expect(monsoon).toEqual({
      id: 'fixture-monsoon-over-pune',
      title: 'Monsoon over Pune',
      prompt: 'Warm lo-fi piano with rain on a tin roof and a slow tabla pulse',
      kind: 'music',
      durationSec: 154,
    });
    const small = MEDIA_FIXTURE_TRACKS.find((t) => t.title === 'Small Rooms ep. 14');
    expect(small?.id).toBe('fixture-small-rooms-ep-14');
    expect(small?.kind).toBe('speech');
  });

  it('has 8 tracks with unique ids, titles and cover seeds', () => {
    expect(MEDIA_FIXTURE_TRACKS).toHaveLength(8);
    expect(new Set(MEDIA_FIXTURE_TRACKS.map((t) => t.id)).size).toBe(8);
    expect(new Set(MEDIA_FIXTURE_TRACKS.map((t) => t.title)).size).toBe(8);
    expect(new Set(MEDIA_FIXTURE_TRACKS.map(coverSeedOf)).size).toBe(8);
  });

  it('covers every cover kind with positive durations and fixture-prefixed ids', () => {
    expect(new Set(MEDIA_FIXTURE_TRACKS.map((t) => t.kind))).toEqual(
      new Set(['music', 'song', 'speech']),
    );
    for (const track of MEDIA_FIXTURE_TRACKS) {
      expect(track.durationSec).toBeGreaterThan(0);
      expect(track.id.startsWith('fixture-')).toBe(true);
      expect(track.prompt.length).toBeGreaterThan(0);
    }
  });
});
