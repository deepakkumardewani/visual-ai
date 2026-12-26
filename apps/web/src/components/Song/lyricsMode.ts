/** How the words get written. Instrumentals have no words and live in the Music studio. */
export const LYRICS_MODE = { write: 'write', auto: 'auto' } as const;
export type LyricsMode = (typeof LYRICS_MODE)[keyof typeof LYRICS_MODE];

export interface LyricsModeOption {
  mode: LyricsMode;
  label: string;
  description: string;
}

export const LYRICS_MODE_OPTIONS: readonly LyricsModeOption[] = [
  {
    mode: LYRICS_MODE.write,
    label: 'Write myself',
    description: 'You write every line',
  },
  {
    mode: LYRICS_MODE.auto,
    label: 'Auto lyrics',
    description: 'Describe an idea and get a draft to edit',
  },
];
