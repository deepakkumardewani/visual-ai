import { describe, expect, it } from 'vitest';
import {
  LYRICS_CONDENSE_INPUT_MAX_CHARS,
  LYRICS_THEME_MAX_CHARS,
  LyricsRequestSchema,
  AutocaptionRequestSchema,
  getVideoBillableSeconds,
  getVideoModelOptions,
  IMAGE_WATERMARK_POSITIONS,
  ImageWatermarkRequestSchema,
  MEDIA_LIBRARY_FEATURES,
  MEDIA_LIST_SORTS,
  MediaAssetBulkDeleteSchema,
  MediaAssetListFiltersSchema,
  MediaAssetPatchSchema,
  MUSIC_STUDIO_MODEL_KEYS,
  MusicRequestSchema,
  SongRequestSchema,
  SPEECH_MODEL_KEYS,
  SpeechRequestSchema,
  VIDEO_STUDIO_MODEL_KEYS,
  VideoRequestSchema,
  VideoWatermarkRequestSchema,
} from './media.js';
import {
  MEDIA_BULK_DELETE_MAX,
  MEDIA_PROMPT_MAX_CHARS,
  MEDIA_SEARCH_MAX,
  IMAGE_WATERMARK_TEXT_LIMIT,
  MEDIA_TITLE_MAX,
  P_VIDEO_MAX_SEC,
  VIDEO_WATERMARK_SIZE,
  VIDEO_WATERMARK_TEXT_LIMIT,
  SONG_LYRICS_LIMITS,
  SONG_PROMPT_LIMITS,
  STABLE_AUDIO_CFG_SCALE,
  STABLE_AUDIO_DURATION_SEC,
  STABLE_AUDIO_STEPS,
} from '../models/media-limits.js';

const JOB_ID = '3f2b8c1e-5d4a-4e6f-8a9b-1c2d3e4f5a6b';

function music(overrides: Record<string, unknown>) {
  return MusicRequestSchema.safeParse({
    jobId: JOB_ID,
    modelKey: 'STABLE_AUDIO_25',
    prompt: 'calm piano',
    ...overrides,
  });
}

function issuePaths(result: ReturnType<typeof music>): string[] {
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('MUSIC_STUDIO_MODEL_KEYS', () => {
  it('lists the three studio models', () => {
    expect([...MUSIC_STUDIO_MODEL_KEYS]).toEqual([
      'STABLE_AUDIO_25',
      'LYRIA_2',
      'MINIMAX_MUSIC_26',
    ]);
  });
});

describe('MusicRequestSchema', () => {
  it('accepts a minimal Stable Audio request', () => {
    expect(music({}).success).toBe(true);
  });

  it('rejects a non-UUID jobId, an empty modelKey and an empty prompt', () => {
    expect(issuePaths(music({ jobId: 'abc' }))).toContain('jobId');
    expect(issuePaths(music({ modelKey: '' }))).toContain('modelKey');
    expect(issuePaths(music({ prompt: '' }))).toContain('prompt');
  });

  it('rejects a prompt over the media prompt limit', () => {
    expect(music({ prompt: 'a'.repeat(MEDIA_PROMPT_MAX_CHARS) }).success).toBe(true);
    expect(issuePaths(music({ prompt: 'a'.repeat(MEDIA_PROMPT_MAX_CHARS + 1) }))).toContain(
      'prompt',
    );
  });

  it('accepts Stable Audio durations at both range boundaries', () => {
    expect(music({ durationSec: STABLE_AUDIO_DURATION_SEC.min }).success).toBe(true);
    expect(music({ durationSec: STABLE_AUDIO_DURATION_SEC.max }).success).toBe(true);
  });

  it('rejects Stable Audio durations just outside the range with a field-level issue', () => {
    const below = music({ durationSec: STABLE_AUDIO_DURATION_SEC.min - 1 });
    const above = music({ durationSec: STABLE_AUDIO_DURATION_SEC.max + 1 });

    expect(issuePaths(below)).toEqual(['durationSec']);
    expect(issuePaths(above)).toEqual(['durationSec']);
    expect(!above.success && above.error.issues[0]?.message).toBe(
      `durationSec must be between ${STABLE_AUDIO_DURATION_SEC.min} and ${STABLE_AUDIO_DURATION_SEC.max}`,
    );
  });

  it('rejects a non-integer duration', () => {
    expect(issuePaths(music({ durationSec: 10.5 }))).toContain('durationSec');
  });

  it('bounds steps and cfgScale to the Stable Audio ranges', () => {
    expect(
      music({ steps: STABLE_AUDIO_STEPS.min, cfgScale: STABLE_AUDIO_CFG_SCALE.max }).success,
    ).toBe(true);
    expect(issuePaths(music({ steps: STABLE_AUDIO_STEPS.max + 1 }))).toEqual(['steps']);
    expect(issuePaths(music({ cfgScale: STABLE_AUDIO_CFG_SCALE.min - 0.5 }))).toEqual(['cfgScale']);
  });

  it('leaves a duration to the API when the model declares none (Lyria)', () => {
    expect(music({ modelKey: 'LYRIA_2', durationSec: 9999 }).success).toBe(true);
  });

  it('leaves an unknown modelKey to the API', () => {
    expect(music({ modelKey: 'NOPE', durationSec: 9999 }).success).toBe(true);
  });

  it('treats a prototype-chain modelKey as unknown', () => {
    expect(music({ modelKey: 'toString', durationSec: 9999 }).success).toBe(true);
  });

  it('requires instrumental true for Minimax 2.6', () => {
    expect(issuePaths(music({ modelKey: 'MINIMAX_MUSIC_26' }))).toEqual(['instrumental']);
    expect(issuePaths(music({ modelKey: 'MINIMAX_MUSIC_26', instrumental: false }))).toEqual([
      'instrumental',
    ]);
    expect(music({ modelKey: 'MINIMAX_MUSIC_26', instrumental: true }).success).toBe(true);
  });

  it('does not require instrumental for models without that switch', () => {
    expect(music({ modelKey: 'LYRIA_2' }).success).toBe(true);
  });

  it('strips cost and quantity the client may send', () => {
    const result = music({ credits: 0, quantity: 99 });

    expect(result.success && result.data).not.toHaveProperty('credits');
    expect(result.success && result.data).not.toHaveProperty('quantity');
  });
});

describe('SongRequestSchema', () => {
  const lyrics = '[Verse]\nHello there';

  it('accepts a valid body and strips model, format and cost fields', () => {
    const result = SongRequestSchema.safeParse({
      jobId: JOB_ID,
      prompt: 'upbeat indie pop',
      lyrics,
      audioFormat: 'wav',
      modelKey: 'LYRIA_2',
    });

    expect(result.success && result.data).toEqual({
      jobId: JOB_ID,
      prompt: 'upbeat indie pop',
      lyrics,
    });
  });

  it('trims the style and enforces its length bounds', () => {
    const body = (prompt: string) => SongRequestSchema.safeParse({ jobId: JOB_ID, prompt, lyrics });

    expect(body(' '.repeat(5) + 'a'.repeat(SONG_PROMPT_LIMITS.min - 1)).success).toBe(false);
    expect(body('a'.repeat(SONG_PROMPT_LIMITS.min)).success).toBe(true);
    expect(body('a'.repeat(SONG_PROMPT_LIMITS.max)).success).toBe(true);
    expect(body('a'.repeat(SONG_PROMPT_LIMITS.max + 1)).success).toBe(false);
  });

  it('enforces the lyrics length bounds', () => {
    const body = (text: string) =>
      SongRequestSchema.safeParse({ jobId: JOB_ID, prompt: 'upbeat indie pop', lyrics: text });

    expect(body('a'.repeat(SONG_LYRICS_LIMITS.min - 1)).success).toBe(false);
    expect(body('a'.repeat(SONG_LYRICS_LIMITS.max)).success).toBe(true);
    expect(body('a'.repeat(SONG_LYRICS_LIMITS.max + 1)).success).toBe(false);
  });

  it('rejects lyrics that are only whitespace', () => {
    const result = SongRequestSchema.safeParse({
      jobId: JOB_ID,
      prompt: 'upbeat indie pop',
      lyrics: ' '.repeat(SONG_LYRICS_LIMITS.min),
    });

    expect(!result.success && result.error.issues[0]?.message).toBe(
      'Lyrics must contain at least one line',
    );
  });
});

describe('LyricsRequestSchema', () => {
  it('accepts full mode with a trimmed theme', () => {
    const result = LyricsRequestSchema.safeParse({ mode: 'full', theme: '  summer road trip ' });

    expect(result.success && result.data).toEqual({ mode: 'full', theme: 'summer road trip' });
  });

  it('rejects an empty or over-long theme', () => {
    expect(LyricsRequestSchema.safeParse({ mode: 'full', theme: '   ' }).success).toBe(false);
    expect(
      LyricsRequestSchema.safeParse({ mode: 'full', theme: 'a'.repeat(LYRICS_THEME_MAX_CHARS + 1) })
        .success,
    ).toBe(false);
  });

  it('accepts section mode with and without a theme', () => {
    expect(
      LyricsRequestSchema.safeParse({ mode: 'section', section: '[Chorus]\nla' }).success,
    ).toBe(true);
    expect(
      LyricsRequestSchema.safeParse({ mode: 'section', section: '[Chorus]\nla', theme: 'joy' })
        .success,
    ).toBe(true);
  });

  it('rejects an empty section', () => {
    expect(LyricsRequestSchema.safeParse({ mode: 'section', section: ' ' }).success).toBe(false);
  });

  it('accepts condense text over the song limit but not over its own cap', () => {
    const over = 'a'.repeat(SONG_LYRICS_LIMITS.max + 1);

    expect(LyricsRequestSchema.safeParse({ mode: 'condense', lyrics: over }).success).toBe(true);
    expect(
      LyricsRequestSchema.safeParse({
        mode: 'condense',
        lyrics: 'a'.repeat(LYRICS_CONDENSE_INPUT_MAX_CHARS + 1),
      }).success,
    ).toBe(false);
    expect(LyricsRequestSchema.safeParse({ mode: 'condense', lyrics: '' }).success).toBe(false);
  });

  it('rejects an unknown mode', () => {
    expect(LyricsRequestSchema.safeParse({ mode: 'poem', theme: 'x' }).success).toBe(false);
  });
});

describe('SpeechRequestSchema', () => {
  const LIMITS = {
    INWORLD_TTS_2: 2000,
    INWORLD_TTS_15_MAX: 2000,
    MINIMAX_SPEECH_28_HD: 10000,
    MINIMAX_SPEECH_28_TURBO: 10000,
    CHATTERBOX_TURBO: 500,
  } as const;

  function speech(overrides: Record<string, unknown>) {
    return SpeechRequestSchema.safeParse({
      jobId: JOB_ID,
      modelKey: 'INWORLD_TTS_2',
      text: 'Hello there',
      ...overrides,
    });
  }

  function firstIssue(result: ReturnType<typeof speech>) {
    return result.success ? undefined : result.error.issues[0];
  }

  it('offers exactly the five speech models and excludes voice cloning', () => {
    expect([...SPEECH_MODEL_KEYS].sort()).toEqual(Object.keys(LIMITS).sort());
    expect(SPEECH_MODEL_KEYS).not.toContain('MINIMAX_VOICE_CLONE');
  });

  it('accepts a minimal valid body', () => {
    expect(speech({}).success).toBe(true);
  });

  it.each(Object.entries(LIMITS))(
    'accepts %s text at its %i-character limit',
    (modelKey, limit) => {
      expect(speech({ modelKey, text: 'a'.repeat(limit) }).success).toBe(true);
    },
  );

  it.each(Object.entries(LIMITS))(
    'rejects %s text one past its %i-character limit on the text field',
    (modelKey, limit) => {
      const issue = firstIssue(speech({ modelKey, text: 'a'.repeat(limit + 1) }));

      expect(issue?.path).toEqual(['text']);
      expect(issue?.message).toBe(`Text must be at most ${limit} characters for this model`);
    },
  );

  it.each([
    ['empty', ''],
    ['whitespace only', ' \n\t '],
  ])('rejects %s text', (_name, text) => {
    const issue = firstIssue(speech({ text }));

    expect(issue?.path).toEqual(['text']);
    expect(issue?.message).toBe('Text is required');
  });

  it.each(['MINIMAX_VOICE_CLONE', 'LYRIA_2', 'NOT_A_MODEL'])(
    'rejects the non-speech model key %s on the modelKey field',
    (modelKey) => {
      expect(firstIssue(speech({ modelKey }))?.path).toEqual(['modelKey']);
    },
  );

  it('rejects an optional short field over 100 characters', () => {
    expect(speech({ voice: 'v'.repeat(101) }).success).toBe(false);
    expect(speech({ voice: 'v'.repeat(100) }).success).toBe(true);
  });

  it('does not carry an unknown client count through to the parsed data', () => {
    const result = speech({ chars: 1, creditCost: 0 });

    expect(result.success && 'chars' in result.data).toBe(false);
    expect(result.success && 'creditCost' in result.data).toBe(false);
  });
});

describe('MEDIA_LIBRARY_FEATURES and MEDIA_LIST_SORTS', () => {
  it('lists every library feature', () => {
    expect([...MEDIA_LIBRARY_FEATURES]).toEqual([
      'song',
      'music',
      'speech',
      'video',
      'watermark_image',
      'watermark_video',
      'autocaption',
    ]);
  });

  it('lists the supported sorts', () => {
    expect([...MEDIA_LIST_SORTS]).toEqual(['newest', 'oldest', 'title', 'longest', 'favorites']);
  });
});

describe('MediaAssetListFiltersSchema', () => {
  it('accepts an empty filter set', () => {
    const result = MediaAssetListFiltersSchema.safeParse({});
    expect(result.success && result.data).toEqual({});
  });

  it('parses a full filter set and turns favorite "true" into boolean true', () => {
    const result = MediaAssetListFiltersSchema.safeParse({
      feature: 'song',
      q: 'lofi',
      sort: 'title',
      favorite: 'true',
    });
    expect(result.success && result.data).toEqual({
      feature: 'song',
      q: 'lofi',
      sort: 'title',
      favorite: true,
    });
  });

  it('trims q before validating', () => {
    const result = MediaAssetListFiltersSchema.safeParse({ q: '  lofi  ' });
    expect(result.success && result.data.q).toBe('lofi');
  });

  it('keeps regex metacharacters in q untouched', () => {
    const result = MediaAssetListFiltersSchema.safeParse({ q: 'a.*(b)[' });
    expect(result.success && result.data.q).toBe('a.*(b)[');
  });

  it('rejects empty and whitespace-only q', () => {
    expect(MediaAssetListFiltersSchema.safeParse({ q: '' }).success).toBe(false);
    const blank = MediaAssetListFiltersSchema.safeParse({ q: '   ' });
    expect(blank.success ? [] : blank.error.issues.map((i) => i.message)).toEqual([
      'q must not be empty',
    ]);
  });

  it('accepts q at the max length and rejects one past it', () => {
    expect(MediaAssetListFiltersSchema.safeParse({ q: 'a'.repeat(MEDIA_SEARCH_MAX) }).success).toBe(
      true,
    );
    expect(
      MediaAssetListFiltersSchema.safeParse({ q: 'a'.repeat(MEDIA_SEARCH_MAX + 1) }).success,
    ).toBe(false);
  });

  it('rejects an unknown feature and an unknown sort', () => {
    expect(MediaAssetListFiltersSchema.safeParse({ feature: 'image' }).success).toBe(false);
    expect(MediaAssetListFiltersSchema.safeParse({ sort: 'random' }).success).toBe(false);
  });

  it.each(['false', '1', 'TRUE', true])('rejects favorite=%s', (value) => {
    const result = MediaAssetListFiltersSchema.safeParse({ favorite: value });
    expect(result.success ? [] : result.error.issues.map((i) => i.message)).toEqual([
      'favorite must be "true"',
    ]);
  });
});

describe('MediaAssetPatchSchema', () => {
  it('accepts a title only and trims it', () => {
    const result = MediaAssetPatchSchema.safeParse({ title: '  My song  ' });
    expect(result.success && result.data).toEqual({ title: 'My song' });
  });

  it('accepts favorite false alone', () => {
    const result = MediaAssetPatchSchema.safeParse({ favorite: false });
    expect(result.success && result.data).toEqual({ favorite: false });
  });

  it('accepts title and favorite together', () => {
    const result = MediaAssetPatchSchema.safeParse({ title: 'Mix', favorite: true });
    expect(result.success && result.data).toEqual({ title: 'Mix', favorite: true });
  });

  it('rejects an empty patch', () => {
    const result = MediaAssetPatchSchema.safeParse({});
    expect(result.success ? [] : result.error.issues.map((i) => i.message)).toEqual([
      'Provide a title or favorite',
    ]);
  });

  it('rejects a blank title', () => {
    const result = MediaAssetPatchSchema.safeParse({ title: '   ' });
    expect(result.success ? [] : result.error.issues.map((i) => i.message)).toContain(
      'Title is required',
    );
  });

  it('accepts a title at the max length and rejects one past it', () => {
    expect(MediaAssetPatchSchema.safeParse({ title: 'a'.repeat(MEDIA_TITLE_MAX) }).success).toBe(
      true,
    );
    expect(
      MediaAssetPatchSchema.safeParse({ title: 'a'.repeat(MEDIA_TITLE_MAX + 1) }).success,
    ).toBe(false);
  });

  it('rejects a non-boolean favorite', () => {
    expect(MediaAssetPatchSchema.safeParse({ favorite: 'true' }).success).toBe(false);
  });
});

describe('MediaAssetBulkDeleteSchema', () => {
  it('accepts a list of ids', () => {
    const result = MediaAssetBulkDeleteSchema.safeParse({ ids: ['a1', 'b2'] });
    expect(result.success && result.data.ids).toEqual(['a1', 'b2']);
  });

  it('rejects a missing or empty ids list', () => {
    expect(MediaAssetBulkDeleteSchema.safeParse({}).success).toBe(false);
    const empty = MediaAssetBulkDeleteSchema.safeParse({ ids: [] });
    expect(empty.success ? [] : empty.error.issues.map((i) => i.message)).toEqual([
      'ids is required',
    ]);
  });

  it('accepts exactly the cap and rejects one past it', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);
    expect(MediaAssetBulkDeleteSchema.safeParse({ ids: ids(MEDIA_BULK_DELETE_MAX) }).success).toBe(
      true,
    );
    expect(
      MediaAssetBulkDeleteSchema.safeParse({ ids: ids(MEDIA_BULK_DELETE_MAX + 1) }).success,
    ).toBe(false);
  });

  it('rejects empty-string ids', () => {
    expect(MediaAssetBulkDeleteSchema.safeParse({ ids: ['ok', ''] }).success).toBe(false);
  });
});

describe('getVideoModelOptions', () => {
  it('returns P_VIDEO options with draft and audio support', () => {
    expect(getVideoModelOptions('P_VIDEO')).toEqual({
      durationSec: { min: 1, max: 20, default: 5 },
      resolutions: ['720p', '1080p'],
      defaultResolution: '720p',
      supportsDraft: true,
      supportsAudio: true,
    });
  });

  it('returns WAN_3 options without draft or audio', () => {
    expect(getVideoModelOptions('WAN_3')).toEqual({
      durationSec: { min: 2, max: 30, default: 5 },
      resolutions: ['480p', '720p', '1080p'],
      defaultResolution: '720p',
      supportsDraft: false,
      supportsAudio: false,
    });
  });

  it('returns undefined for a key the Video studio does not serve', () => {
    expect(getVideoModelOptions('STABLE_AUDIO_25')).toBeUndefined();
    expect(getVideoModelOptions('NOPE')).toBeUndefined();
  });

  it('serves exactly the declared studio keys', () => {
    expect([...VIDEO_STUDIO_MODEL_KEYS]).toEqual(['P_VIDEO', 'WAN_3']);
  });
});

describe('getVideoBillableSeconds', () => {
  it('uses the requested length when there is no audio', () => {
    expect(getVideoBillableSeconds({ durationSec: 7 })).toBe(7);
  });

  it('rounds the audio length up', () => {
    expect(getVideoBillableSeconds({ durationSec: 7, audioDurationSec: 9.2 })).toBe(10);
  });

  it('clamps long audio to the P_VIDEO maximum', () => {
    expect(getVideoBillableSeconds({ durationSec: 7, audioDurationSec: 45.5 })).toBe(
      P_VIDEO_MAX_SEC,
    );
  });

  it('keeps an exact whole-second audio length', () => {
    expect(getVideoBillableSeconds({ durationSec: 7, audioDurationSec: 12 })).toBe(12);
  });
});

describe('VideoRequestSchema', () => {
  const base = {
    jobId: JOB_ID,
    modelKey: 'P_VIDEO',
    prompt: 'a fox running',
    durationSec: 5,
    resolution: '720p',
  };
  const video = (overrides: Record<string, unknown> = {}) =>
    VideoRequestSchema.safeParse({ ...base, ...overrides });
  const messages = (result: ReturnType<typeof video>) =>
    result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);

  it('accepts a valid P_VIDEO request with draft and audio', () => {
    expect(video({ draft: true, audioUploadId: 'aud1', imageUploadId: 'img1' }).success).toBe(true);
  });

  it('accepts a valid WAN_3 request', () => {
    expect(video({ modelKey: 'WAN_3', durationSec: 30, resolution: '480p' }).success).toBe(true);
  });

  it('rejects a model the Video studio does not serve', () => {
    expect(messages(video({ modelKey: 'STABLE_AUDIO_25' }))).toEqual([
      'modelKey: modelKey must be one of P_VIDEO, WAN_3',
    ]);
  });

  it('enforces the duration range per model', () => {
    expect(messages(video({ durationSec: 0 }))).toEqual([
      'durationSec: durationSec must be between 1 and 20',
    ]);
    expect(messages(video({ durationSec: 21 }))).toEqual([
      'durationSec: durationSec must be between 1 and 20',
    ]);
    expect(messages(video({ modelKey: 'WAN_3', durationSec: 1 }))).toEqual([
      'durationSec: durationSec must be between 2 and 30',
    ]);
    expect(video({ durationSec: 20 }).success).toBe(true);
  });

  it('rejects a non-integer duration', () => {
    expect(video({ durationSec: 5.5 }).success).toBe(false);
  });

  it('rejects a resolution the model lacks', () => {
    expect(messages(video({ resolution: '480p' }))).toEqual([
      'resolution: resolution must be one of 720p, 1080p',
    ]);
  });

  it('rejects an empty resolution', () => {
    expect(messages(video({ resolution: '' }))).toContain('resolution: resolution is required');
  });

  it('rejects draft and audio on WAN_3', () => {
    const result = video({
      modelKey: 'WAN_3',
      resolution: '720p',
      draft: true,
      audioUploadId: 'a',
    });
    expect(messages(result)).toEqual([
      'draft: draft is not available for this model',
      'audioUploadId: audio is not available for this model',
    ]);
  });

  it('accepts draft false on WAN_3', () => {
    expect(video({ modelKey: 'WAN_3', draft: false }).success).toBe(true);
  });

  it('rejects a blank prompt', () => {
    expect(messages(video({ prompt: '   ' }))).toContain('prompt: Prompt is required');
  });

  it('rejects a prompt over the max length', () => {
    expect(video({ prompt: 'a'.repeat(MEDIA_PROMPT_MAX_CHARS + 1) }).success).toBe(false);
  });

  it('rejects empty upload ids', () => {
    expect(video({ audioUploadId: '' }).success).toBe(false);
    expect(video({ imageUploadId: '' }).success).toBe(false);
  });
});

describe('ImageWatermarkRequestSchema', () => {
  const base = {
    jobId: JOB_ID,
    uploadId: 'up1',
    watermarkText: 'Mine',
    position: 'center',
    scale: 0.18,
    opacity: 0.65,
  };
  const parse = (overrides: Record<string, unknown> = {}) =>
    ImageWatermarkRequestSchema.safeParse({ ...base, ...overrides });

  it('accepts a valid request and trims the text', () => {
    const result = parse({ watermarkText: '  Mine  ' });
    expect(result.success && result.data.watermarkText).toBe('Mine');
  });

  it('accepts all nine positions', () => {
    expect(IMAGE_WATERMARK_POSITIONS).toHaveLength(9);
    expect(IMAGE_WATERMARK_POSITIONS.map((position) => parse({ position }).success)).toEqual(
      Array(9).fill(true),
    );
  });

  it('rejects an unknown position', () => {
    expect(parse({ position: 'middle' }).success).toBe(false);
  });

  it('enforces the scale bounds', () => {
    expect(parse({ scale: 0.01 }).success).toBe(true);
    expect(parse({ scale: 1 }).success).toBe(true);
    expect(parse({ scale: 0.009 }).success).toBe(false);
    expect(parse({ scale: 1.01 }).success).toBe(false);
  });

  it('enforces the opacity bounds', () => {
    expect(parse({ opacity: 0 }).success).toBe(true);
    expect(parse({ opacity: 1 }).success).toBe(true);
    expect(parse({ opacity: -0.1 }).success).toBe(false);
    expect(parse({ opacity: 1.1 }).success).toBe(false);
  });

  it('rejects blank text and text over the limit', () => {
    const blank = parse({ watermarkText: '  ' });
    expect(blank.success ? [] : blank.error.issues.map((i) => i.message)).toEqual([
      'Watermark text is required',
    ]);
    expect(parse({ watermarkText: 'a'.repeat(IMAGE_WATERMARK_TEXT_LIMIT) }).success).toBe(true);
    const long = parse({ watermarkText: 'a'.repeat(IMAGE_WATERMARK_TEXT_LIMIT + 1) });
    expect(long.success ? [] : long.error.issues.map((i) => i.message)).toEqual([
      `Watermark text must be at most ${IMAGE_WATERMARK_TEXT_LIMIT} characters`,
    ]);
  });

  it('rejects a missing upload id', () => {
    expect(parse({ uploadId: '' }).success).toBe(false);
  });
});

describe('VideoWatermarkRequestSchema', () => {
  const base = { jobId: JOB_ID, uploadId: 'up1', watermarkText: 'Mine', size: 40 };
  const parse = (overrides: Record<string, unknown> = {}) =>
    VideoWatermarkRequestSchema.safeParse({ ...base, ...overrides });

  it('accepts a valid request', () => {
    expect(parse().success).toBe(true);
  });

  it('enforces integer size bounds', () => {
    expect(parse({ size: VIDEO_WATERMARK_SIZE.min }).success).toBe(true);
    expect(parse({ size: VIDEO_WATERMARK_SIZE.max }).success).toBe(true);
    expect(parse({ size: 0 }).success).toBe(false);
    expect(parse({ size: VIDEO_WATERMARK_SIZE.max + 1 }).success).toBe(false);
    expect(parse({ size: 40.5 }).success).toBe(false);
  });

  it('enforces the text limit', () => {
    expect(parse({ watermarkText: 'a'.repeat(VIDEO_WATERMARK_TEXT_LIMIT) }).success).toBe(true);
    expect(parse({ watermarkText: 'a'.repeat(VIDEO_WATERMARK_TEXT_LIMIT + 1) }).success).toBe(
      false,
    );
    expect(parse({ watermarkText: ' ' }).success).toBe(false);
  });
});

describe('AutocaptionRequestSchema', () => {
  it('accepts an upload id and rejects an empty one', () => {
    expect(AutocaptionRequestSchema.safeParse({ jobId: JOB_ID, uploadId: 'up1' }).success).toBe(
      true,
    );
    expect(AutocaptionRequestSchema.safeParse({ jobId: JOB_ID, uploadId: '' }).success).toBe(false);
  });

  it('rejects a non-uuid job id', () => {
    expect(AutocaptionRequestSchema.safeParse({ jobId: 'x', uploadId: 'up1' }).success).toBe(false);
  });
});
