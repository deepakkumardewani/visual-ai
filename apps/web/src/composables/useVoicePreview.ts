import type { VoiceCatalogKey } from '@visual-ai/shared';
import { computed, toValue, type MaybeRefOrGetter } from 'vue';

import { usePlayerStore, type PlayerTrack } from '@/stores/player';

import { artworkDataUrl, type CoverKind } from '@/utils/coverArt';
import { voiceSampleFor } from '@/utils/voiceSamples';
import { voiceKey } from '@/utils/voiceTraits';

const FACE_KIND: CoverKind = 'speech';
const PREVIEW_ID_PREFIX = 'voice-sample:';
const PREVIEW_LABEL = 'Voice preview';
export const NO_PREVIEW_HINT = 'Preview not available';

export interface PreviewVoice {
  catalog: VoiceCatalogKey;
  voiceId: string;
  /** Display name; also the player title while the sample plays. */
  name: string;
  /** Shown beside "Voice preview" in the player. */
  modelName: string;
}

/** A stock voice's face and its static sample. It only ever plays a hosted clip, never a paid run (R29). */
export function useVoicePreview(voice: MaybeRefOrGetter<PreviewVoice>) {
  const player = usePlayerStore();

  const key = computed(() => voiceKey(toValue(voice).catalog, toValue(voice).voiceId));
  const sample = computed(() => voiceSampleFor(toValue(voice).catalog, toValue(voice).voiceId));
  const face = computed(() => artworkDataUrl(key.value, FACE_KIND));
  const trackId = computed(() => `${PREVIEW_ID_PREFIX}${key.value}`);
  const isCurrent = computed(() => player.nowPlayingId === trackId.value);
  const isPlaying = computed(() => isCurrent.value && player.status === 'playing');
  const label = computed(() => {
    const { name } = toValue(voice);
    if (!sample.value) return `${NO_PREVIEW_HINT} for ${name}`;
    return isPlaying.value ? `Pause preview of ${name}` : `Preview ${name}`;
  });

  function toggle() {
    if (!sample.value) return;
    if (isCurrent.value) {
      player.toggle();
      return;
    }
    const { name, modelName } = toValue(voice);
    const track: PlayerTrack = {
      id: trackId.value,
      title: name,
      src: sample.value,
      artist: `${PREVIEW_LABEL} · ${modelName}`,
      coverSeed: key.value,
      coverKind: FACE_KIND,
    };
    void player.play(track);
  }

  return { key, sample, face, isPlaying, label, toggle };
}
