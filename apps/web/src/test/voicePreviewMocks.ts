import { vi } from 'vitest';

import type { VoiceKey } from '@/utils/voiceTraits';
import { VOICE_SAMPLES } from '@/utils/voiceSamples';

/** Stands in for the one audio element, so a preview never loads or plays a real clip. */
class FakeAudio extends EventTarget {
  src = '';
  paused = true;
  play = vi.fn(async () => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  });
}

/**
 * Fakes the audio element and empties the sample manifest, so tests do not depend on which clips the
 * owner has shipped. Call restore() in afterEach.
 */
export function installVoicePreviewMocks() {
  const shipped = { ...VOICE_SAMPLES };
  const clearManifest = () => {
    for (const key of Object.keys(VOICE_SAMPLES) as VoiceKey[]) delete VOICE_SAMPLES[key];
  };
  clearManifest();
  vi.stubGlobal('Audio', FakeAudio);

  return {
    addClip(key: VoiceKey, src: string) {
      VOICE_SAMPLES[key] = src;
    },
    restore() {
      clearManifest();
      Object.assign(VOICE_SAMPLES, shipped);
      vi.unstubAllGlobals();
    },
  };
}
