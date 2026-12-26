/**
 * Audition clips for stock voices (R29, R29b), keyed `${voiceCatalog}:${voiceId}` with the value
 * `/voice-samples/<catalog>/<id>.mp3`, served from `public/`. The owner records the clips and adds
 * an entry per file; they are never generated. A voice with no entry has no preview.
 */
import type { VoiceCatalogKey } from '@visual-ai/shared';

import { voiceKey, type VoiceKey } from './voiceTraits';

export const VOICE_SAMPLES: Partial<Record<VoiceKey, string>> = {};

export function voiceSampleFor(catalog: VoiceCatalogKey, voiceId: string): string | undefined {
  return VOICE_SAMPLES[voiceKey(catalog, voiceId)];
}
