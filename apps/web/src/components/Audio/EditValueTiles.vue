<script setup lang="ts">
/** Fade in, Fade out, Volume and Speed of the edit, each readable and adjustable in place. */
import { computed } from 'vue';

import {
  edgeFadeSeconds,
  gainDbOf,
  maxEdgeFadeSeconds,
  speedOf,
  type EditState,
} from '@/utils/audioEditMath';

import EditValueTile from './EditValueTile.vue';

type TileId = 'fade-in' | 'fade-out' | 'volume' | 'speed';

const MINUS = '\u2212';
const FADE_STEP_SEC = 0.1;
const VOLUME = { min: -12, max: 6, step: 1 } as const;
const SPEED = { min: 0.5, max: 2, step: 0.05 } as const;

const props = defineProps<{ edit: EditState }>();
const emit = defineEmits<{
  change: [id: TileId, value: number];
  undo: [];
  redo: [];
}>();

const formatFade = (seconds: number) => `${seconds.toFixed(1)} s`;
const formatSpeed = (speed: number) => `${speed.toFixed(2)}\u00d7`;
function formatVolume(gainDb: number): string {
  const sign = gainDb > 0 ? '+' : gainDb < 0 ? MINUS : '';
  return `${sign}${Math.abs(gainDb)} dB`;
}

const isEmpty = computed(() => props.edit.segments.length === 0);

const tiles = computed(() => [
  {
    id: 'fade-in' as const,
    label: 'Fade in',
    value: edgeFadeSeconds(props.edit, 'in'),
    min: 0,
    max: maxEdgeFadeSeconds(props.edit, 'in'),
    step: FADE_STEP_SEC,
    format: formatFade,
  },
  {
    id: 'fade-out' as const,
    label: 'Fade out',
    value: edgeFadeSeconds(props.edit, 'out'),
    min: 0,
    max: maxEdgeFadeSeconds(props.edit, 'out'),
    step: FADE_STEP_SEC,
    format: formatFade,
  },
  {
    id: 'volume' as const,
    label: 'Volume',
    value: gainDbOf(props.edit),
    ...VOLUME,
    format: formatVolume,
  },
  {
    id: 'speed' as const,
    label: 'Speed',
    value: speedOf(props.edit),
    ...SPEED,
    format: formatSpeed,
  },
]);
</script>

<template>
  <div class="tw-flex tw-flex-col tw-gap-2" data-testid="edit-tiles">
    <div
      role="group"
      aria-label="Edit values"
      class="tw-grid tw-grid-cols-2 tw-gap-3 md:tw-grid-cols-4"
    >
      <EditValueTile
        v-for="tile in tiles"
        :key="tile.id"
        :data-testid="`edit-tile-${tile.id}`"
        :label="tile.label"
        :value="tile.value"
        :min="tile.min"
        :max="tile.max"
        :step="tile.step"
        :format="tile.format"
        :disabled="isEmpty"
        @change="emit('change', tile.id, $event)"
        @undo="emit('undo')"
        @redo="emit('redo')"
      />
    </div>
    <p class="tw-m-0 tw-text-xs tw-text-ink-muted">
      You hear fades, volume, speed and Normalize in the exported file, not in this preview. Speed
      also changes the pitch.
    </p>
  </div>
</template>
