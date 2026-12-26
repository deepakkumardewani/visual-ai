/** Studio copy that only promises what the chosen model and the recorded clips can do. */
import { getModelDefinition, TTS_VOICES, type SpeechModelKey } from '@visual-ai/shared';

import { tagItemsForModel } from '@/components/Speech/cueLabels';

import { voiceSampleFor } from '@/utils/voiceSamples';

const supportsPauses = (model: SpeechModelKey) =>
  tagItemsForModel(model).some(({ group }) => group === 'pause');

/** True once at least one of the model's voices has a recorded clip to play. */
function hasVoicePreview(model: SpeechModelKey): boolean {
  const catalog = getModelDefinition(model).media?.voices;
  if (!catalog) return false;
  return TTS_VOICES[catalog].some(({ id }) => voiceSampleFor(catalog, id) !== undefined);
}

export function scriptPlaceholder(model: SpeechModelKey): string {
  const cues = supportsPauses(model) ? 'a pause or a cue' : 'a cue';
  return `Write what they should say. Type / for ${cues}.`;
}

export function speechLede(model: SpeechModelKey): string {
  const cues = supportsPauses(model) ? 'pauses and cues' : 'cues';
  const casting = hasVoicePreview(model)
    ? 'Then audition a voice and cast it.'
    : 'Then choose a voice to read it.';
  return `Write the lines like a script, with ${cues} where you want them. ${casting}`;
}
