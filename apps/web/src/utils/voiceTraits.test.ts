import { TTS_VOICES } from '@visual-ai/shared';
import type { VoiceCatalogKey } from '@visual-ai/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { VOICE_TRAITS, voiceDisplayName, voiceKey, voiceTraitsFor } from '@/utils/voiceTraits';

describe('voiceKey', () => {
  it('joins the catalog and voice id with a colon', () => {
    expect(voiceKey('minimax', 'English_Wiselady')).toBe('minimax:English_Wiselady');
  });
});

describe('voiceTraitsFor', () => {
  afterEach(() => {
    delete VOICE_TRAITS['minimax:English_Wiselady'];
  });

  it.each([
    ['inworld', 'Ashley', 'warm · female · US'],
    ['inworld', 'Dennis', 'calm · male · US'],
    ['inworld', 'Alex', 'bright · male · US'],
    ['inworld', 'Darlene', 'mature · female · US'],
    ['chatterbox', 'Meera', 'soft · female · IN'],
  ] as const)('shows the approved traits for %s:%s', (catalog, voiceId, expected) => {
    expect(voiceTraitsFor(catalog, voiceId)).toBe(expected);
  });

  it.each([
    [['deep'], 'deep'],
    [['deep', 'male'], 'deep · male'],
  ] as const)('joins only the values present in %j', (traits, expected) => {
    VOICE_TRAITS['minimax:English_Wiselady'] = traits;

    expect(voiceTraitsFor('minimax', 'English_Wiselady')).toBe(expected);
  });

  it.each([
    ['chatterbox', 'Andy'],
    ['minimax', 'English_Wiselady'],
    ['chatterbox', 'Ashley'],
    ['inworld', ''],
  ] as const)('omits traits for %s:"%s", which has no entry', (catalog, voiceId) => {
    expect(voiceTraitsFor(catalog, voiceId)).toBeUndefined();
  });

  it('only lists traits for voices that exist in their catalog', () => {
    const keys = Object.keys(VOICE_TRAITS);
    const stockKeys = (Object.keys(TTS_VOICES) as VoiceCatalogKey[]).flatMap((catalog) =>
      TTS_VOICES[catalog].map(({ id }) => `${catalog}:${id}`),
    );

    expect(keys).toHaveLength(5);
    expect(stockKeys).toEqual(expect.arrayContaining(keys));
  });
});

describe('voiceDisplayName', () => {
  it.each([
    ['English_Wiselady', 'English Wiselady'],
    ['a_b_c', 'a b c'],
    ['Ashley', 'Ashley'],
    ['', ''],
  ])('labels "%s" as "%s"', (voiceId, label) => {
    expect(voiceDisplayName(voiceId)).toBe(label);
  });
});
