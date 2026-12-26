import { TTS_VOICES } from '@visual-ai/shared';
import type { VoiceCatalogKey } from '@visual-ai/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { VOICE_SAMPLES, voiceSampleFor } from '@/utils/voiceSamples';

const stockVoices = (Object.keys(TTS_VOICES) as VoiceCatalogKey[]).flatMap((catalog) =>
  TTS_VOICES[catalog].map(({ id }) => ({ catalog, id })),
);

const ASHLEY_CLIP = '/voice-samples/inworld/Ashley.mp3';

describe('voiceSampleFor', () => {
  afterEach(() => {
    delete VOICE_SAMPLES['inworld:Ashley'];
  });

  it('has stock voices in all three catalogs to check', () => {
    expect(new Set(stockVoices.map((voice) => voice.catalog))).toEqual(
      new Set(['inworld', 'minimax', 'chatterbox']),
    );
  });

  // The manifest ships empty (R29b). Update this case when the owner records clips.
  it.each(stockVoices)('has no preview for $catalog:$id in the shipped manifest', (voice) => {
    expect(voiceSampleFor(voice.catalog, voice.id)).toBeUndefined();
  });

  it('returns the clip listed for the voice', () => {
    VOICE_SAMPLES['inworld:Ashley'] = ASHLEY_CLIP;

    expect(voiceSampleFor('inworld', 'Ashley')).toBe(ASHLEY_CLIP);
  });

  it('does not share a clip with the same voice id in another catalog', () => {
    VOICE_SAMPLES['inworld:Ashley'] = ASHLEY_CLIP;

    expect(voiceSampleFor('minimax', 'Ashley')).toBeUndefined();
  });

  it('returns undefined for an empty voice id', () => {
    expect(voiceSampleFor('inworld', '')).toBeUndefined();
  });
});
