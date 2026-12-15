import type { CoverKind } from '@/utils/coverArt';

export interface MediaFixtureTrack {
  /** Fixed id: part of the cover seed, so a track has the same sleeve on every surface. */
  id: string;
  title: string;
  prompt: string;
  kind: CoverKind;
  durationSec: number;
}

/** Named tracks shared by every unit test, e2e stub and screenshot (R98). Never change ids or prompts. */
export const MEDIA_FIXTURE_TRACKS: readonly MediaFixtureTrack[] = [
  {
    id: 'fixture-monsoon-over-pune',
    title: 'Monsoon over Pune',
    prompt: 'Warm lo-fi piano with rain on a tin roof and a slow tabla pulse',
    kind: 'music',
    durationSec: 154,
  },
  {
    id: 'fixture-small-rooms-ep-14',
    title: 'Small Rooms ep. 14',
    prompt: 'Conversational podcast intro, calm host, soft room tone',
    kind: 'speech',
    durationSec: 48,
  },
  {
    id: 'fixture-last-train-home',
    title: 'Last Train Home',
    prompt: 'Indie folk song about the last train home, acoustic guitar and harmonies',
    kind: 'song',
    durationSec: 201,
  },
  {
    id: 'fixture-copper-hours',
    title: 'Copper Hours',
    prompt: 'Ambient synth pads at golden hour, slow evolving texture',
    kind: 'music',
    durationSec: 187,
  },
  {
    id: 'fixture-paper-lanterns',
    title: 'Paper Lanterns',
    prompt: 'Dream pop song with airy vocals about floating paper lanterns',
    kind: 'song',
    durationSec: 176,
  },
  {
    id: 'fixture-station-announcement',
    title: 'Station Announcement',
    prompt: 'Clear announcer voice reading a railway platform notice',
    kind: 'speech',
    durationSec: 22,
  },
  {
    id: 'fixture-ember-drive',
    title: 'Ember Drive',
    prompt: 'Driving synthwave with warm analog bass and gated snare',
    kind: 'music',
    durationSec: 212,
  },
  {
    id: 'fixture-umber-lullaby',
    title: 'Umber Lullaby',
    prompt: 'Gentle lullaby song with music box and soft female vocal',
    kind: 'song',
    durationSec: 133,
  },
];
