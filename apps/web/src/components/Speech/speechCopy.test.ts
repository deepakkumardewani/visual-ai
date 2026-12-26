import type { SpeechModelKey } from '@visual-ai/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { filterTagItems, groupedTagItems } from '@/components/Speech/cueLabels';
import { scriptPlaceholder, speechLede } from '@/components/Speech/speechCopy';
import { VOICE_SAMPLES } from '@/utils/voiceSamples';

const INWORLD_2: SpeechModelKey = 'INWORLD_TTS_2';
const INWORLD_15: SpeechModelKey = 'INWORLD_TTS_15_MAX';
const MODELS: SpeechModelKey[] = [
  INWORLD_2,
  INWORLD_15,
  'MINIMAX_SPEECH_28_HD',
  'MINIMAX_SPEECH_28_TURBO',
  'CHATTERBOX_TURBO',
];

afterEach(() => {
  delete VOICE_SAMPLES['inworld:Dennis'];
});

describe('scriptPlaceholder', () => {
  it('offers only cues when the model has no pause', () => {
    expect(scriptPlaceholder(INWORLD_2)).toBe('Write what they should say. Type / for a cue.');
  });

  it('offers a pause when the model has one', () => {
    expect(scriptPlaceholder(INWORLD_15)).toBe(
      'Write what they should say. Type / for a pause or a cue.',
    );
  });

  it.each(MODELS)('mentions a pause for %s only when its slash menu inserts one', (model) => {
    const hasPause = filterTagItems(groupedTagItems(model), 'pause').some(
      ({ node }) => node.type === 'pause',
    );
    expect(scriptPlaceholder(model).includes('pause')).toBe(hasPause);
    expect(speechLede(model).includes('pauses')).toBe(hasPause);
  });
});

describe('speechLede', () => {
  it('promises neither pauses nor auditions when neither is available', () => {
    expect(speechLede(INWORLD_2)).toBe(
      'Write the lines like a script, with cues where you want them. Then choose a voice to read it.',
    );
  });

  it('offers an audition once a voice of the model has a clip', () => {
    VOICE_SAMPLES['inworld:Dennis'] = '/voice-samples/inworld/Dennis.mp3';
    expect(speechLede(INWORLD_15)).toBe(
      'Write the lines like a script, with pauses and cues where you want them. Then audition a voice and cast it.',
    );
  });

  it('does not offer an audition for clips of another model', () => {
    VOICE_SAMPLES['inworld:Dennis'] = '/voice-samples/inworld/Dennis.mp3';
    expect(speechLede('CHATTERBOX_TURBO')).not.toContain('audition');
  });
});
