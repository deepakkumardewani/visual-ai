import type { HistoryChipId } from '@/pages/utils';
import type { CoverKind } from '@/utils/coverArt';
import { APP_SURFACE, type AppSurfaceName } from '@/utils/dashboardRoutes';

export type LibraryEmptyState = 'loading' | 'empty' | 'no-results';

/** The library tabs plus the profile Favorites list, which reuses the same empty treatment. */
export type LibraryEmptyCopyId = HistoryChipId | 'favorites';

export interface ShelfSleeve {
  title: string;
  detail: string;
  /** Set where the shelf mixes types (All); otherwise the tab's own kind applies. */
  kind?: CoverKind;
}

export interface EmptyCopy {
  eyebrow: string;
  heading: string;
  body: string;
  action: string;
  route: AppSurfaceName;
  /** Ghost sleeves hint at what a first item looks like; visual tabs get blank prints instead. */
  kind: CoverKind | null;
  shelf: readonly ShelfSleeve[];
  /** "No songs have that in …": the noun and the fields search covers for this tab. */
  noun: string;
  fields: string;
}

/** One action per tab, always the studio that fills it (R50). */
export const EMPTY_COPY: Record<LibraryEmptyCopyId, EmptyCopy> = {
  all: {
    eyebrow: 'Library',
    heading: 'Nothing on the shelf yet.',
    body: 'Images, videos, music, songs and speech all land here once you make them.',
    action: 'Make an image',
    route: APP_SURFACE.CREATE,
    kind: null,
    shelf: [
      { title: 'A street market at dusk', detail: 'Image · from one sentence' },
      { title: 'Rain on a tin roof, looped', detail: 'Music · pick a mood', kind: 'music' },
      { title: 'A birthday song for Meher', detail: 'Song · lyrics optional', kind: 'song' },
    ],
    noun: 'items',
    fields: 'titles, prompts or lyrics',
  },
  images: {
    eyebrow: 'Images',
    heading: 'No images on the wall yet.',
    body: 'Describe a scene in a sentence and your first print hangs here, ready to edit or share.',
    action: 'Make an image',
    route: APP_SURFACE.CREATE,
    kind: null,
    shelf: [
      { title: 'A street market at dusk', detail: 'Image · from one sentence' },
      { title: 'Your dog as an oil painting', detail: 'Image · from a photo' },
      { title: 'A poster for Sunday brunch', detail: 'Image · any aspect ratio' },
    ],
    noun: 'images',
    fields: 'prompts',
  },
  videos: {
    eyebrow: 'Videos',
    heading: 'No videos on the reel yet.',
    body: 'Start from a prompt or a still and your first clip lands here with its poster frame.',
    action: 'Make a video',
    route: APP_SURFACE.VIDEO,
    kind: null,
    shelf: [
      { title: 'Waves rolling into Juhu', detail: 'Video · from a prompt' },
      { title: 'Your photo, gently moving', detail: 'Video · from an image' },
      { title: 'A ten second product loop', detail: 'Video · up to 10 seconds' },
    ],
    noun: 'videos',
    fields: 'titles or prompts',
  },
  music: {
    eyebrow: 'Music',
    heading: 'No music on the shelf yet.',
    body: 'Pick a mood and a genre, and your first track lands here with its own cover and waveform.',
    action: 'Make music',
    route: APP_SURFACE.AUDIO_MUSIC,
    kind: 'music',
    shelf: [
      { title: 'Lo-fi for a late night', detail: 'Music · pick a mood' },
      { title: 'Rain on a tin roof, looped', detail: 'Music · ambient and slow' },
      { title: 'Something for a road trip', detail: 'Music · up to 3 minutes' },
    ],
    noun: 'tracks',
    fields: 'titles or prompts',
  },
  songs: {
    eyebrow: 'Songs',
    heading: 'No songs on the shelf yet.',
    body: 'Write a few lines, pick a style, and your first song lands here with its own cover and waveform.',
    action: 'Make a song',
    route: APP_SURFACE.AUDIO_SONG,
    kind: 'song',
    shelf: [
      { title: 'A chorus about the monsoon', detail: 'Song · write lyrics or let them be written' },
      { title: 'Your next road trip anthem', detail: 'Song · pick a vibe and a voice' },
      { title: 'Something for Sunday morning', detail: 'Song · up to 4 minutes' },
    ],
    noun: 'songs',
    fields: 'titles or lyrics',
  },
  speech: {
    eyebrow: 'Speech',
    heading: 'No voices on the shelf yet.',
    body: 'Paste a script, choose a voice, and your first reading lands here ready to play.',
    action: 'Make speech',
    route: APP_SURFACE.AUDIO_SPEECH,
    kind: 'speech',
    shelf: [
      { title: 'A welcome for your podcast', detail: 'Speech · any script' },
      { title: 'Bedtime story, read slowly', detail: 'Speech · pick a voice' },
      { title: 'A product demo voice-over', detail: 'Speech · many languages' },
    ],
    noun: 'clips',
    fields: 'titles or scripts',
  },
  // Favorites only hold images, so the ghost shelf and the action are image ones.
  favorites: {
    eyebrow: 'Favorites',
    heading: 'Nothing kept here yet.',
    body: 'Tap the heart on any image and it waits here, easy to find again.',
    action: 'Make an image',
    route: APP_SURFACE.CREATE,
    kind: null,
    shelf: [
      { title: 'The one you’d frame', detail: 'Image · tap the heart' },
      { title: 'A look to reuse later', detail: 'Image · prompt kept with it' },
      { title: 'Your best take of the week', detail: 'Image · one tap away' },
    ],
    noun: 'favorites',
    fields: 'prompts',
  },
};

/** Quiet loading: static blocks that fade down the page; never a shimmer (R66). */
export const LOADING_TILES = 5;
export const LOADING_ROWS = 4;
export const COMPACT_LOADING_ROWS = 5;
export const LIBRARY_LOADING_LABEL = 'Loading your library';

const LOADING_FADE_CLASSES = [
  'tw-opacity-100',
  'tw-opacity-80',
  'tw-opacity-60',
  'tw-opacity-45',
  'tw-opacity-30',
] as const;

/** Each step down the page is a little fainter, so the placeholder reads as "arriving". */
export function loadingFadeClass(index: number): string {
  return LOADING_FADE_CLASSES[Math.min(index, LOADING_FADE_CLASSES.length - 1)];
}

/** One wording for a failed library load, shared by every host of the library list. */
export const LIBRARY_LOAD_ERROR = {
  heading: 'Your library didn’t load.',
  message: 'We couldn’t reach the server. Nothing was changed, and your credits are as they were.',
} as const;

/** A later page failed: the list shown so far is real, but it may not be everything. */
export const LIBRARY_MORE_ERROR = {
  heading: 'The rest of your library didn’t load.',
  message: 'There may be more to show here. Your saved items are safe.',
  inline: 'Couldn’t load more of your library.',
} as const;
