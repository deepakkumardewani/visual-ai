/**
 * Display-only traits for stock voices (R29a): tone, gender presentation, accent. Only voices with
 * traits approved in the speech studio mockup are listed; the rest show no traits line.
 */
import type { VoiceCatalogKey } from '@visual-ai/shared';

export type VoiceKey = `${VoiceCatalogKey}:${string}`;

/** At most three values, enforced by the type. */
type VoiceTraits = readonly [string, string?, string?];

const TRAIT_SEPARATOR = ' · ';

export const voiceKey = (catalog: VoiceCatalogKey, voiceId: string): VoiceKey =>
  `${catalog}:${voiceId}`;

export const VOICE_TRAITS: Partial<Record<VoiceKey, VoiceTraits>> = {
  'inworld:Ashley': ['warm', 'female', 'US'],
  'inworld:Dennis': ['calm', 'male', 'US'],
  'inworld:Alex': ['bright', 'male', 'US'],
  'inworld:Darlene': ['mature', 'female', 'US'],
  'chatterbox:Meera': ['soft', 'female', 'IN'],
};

export function voiceTraitsFor(catalog: VoiceCatalogKey, voiceId: string): string | undefined {
  return VOICE_TRAITS[voiceKey(catalog, voiceId)]?.join(TRAIT_SEPARATOR);
}

/** Some catalog ids carry underscores ("English_Wiselady"); only the label is cleaned up. */
export function voiceDisplayName(voiceId: string): string {
  return voiceId.replaceAll('_', ' ');
}
