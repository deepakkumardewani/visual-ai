<script setup lang="ts">
import { computed, inject, ref } from 'vue';

import { REVEAL_SCROLLER_KEY } from '@/directives/reveal';
import { samplePreview, type FeatureSamples } from '@/utils/featureSamples';

const props = defineProps<{
  samples: FeatureSamples;
  /** Index loaded in the hero stage; its tile is left out of the wall. */
  selected: number;
  heading?: string;
}>();

const emit = defineEmits<{ select: [index: number] }>();

/** Fewer extras than this merge into the hero strip instead of getting a wall of their own. */
const MIN_WALL_TILES = 3;
const TILE_STAGGER_SECONDS = 0.08;

interface Tile {
  index: number;
  front: string;
  frontAlt: string;
  /** What the hover / toggle reveals: the original photo, or the prompt text. */
  backSrc?: string;
  backText?: string;
  toggleLabel: string;
}

const revealScroller = inject(REVEAL_SCROLLER_KEY, null);
const reveal = (delay = 0) => ({ delay, scroller: revealScroller });
const flipped = ref<Set<number>>(new Set());

function buildTile(set: FeatureSamples, index: number): Tile {
  const { src, alt } = samplePreview(set, index);
  if (set.kind === 'compare') {
    return {
      index,
      front: src,
      frontAlt: alt,
      backSrc: set.samples[index].before,
      toggleLabel: 'Show original',
    };
  }
  if (set.kind === 'cutout') {
    return {
      index,
      front: src,
      frontAlt: alt,
      backSrc: set.samples[index].original,
      toggleLabel: 'Show original',
    };
  }
  return {
    index,
    front: src,
    frontAlt: alt,
    backText: set.samples[index].prompt,
    toggleLabel: 'Show prompt',
  };
}

const tiles = computed(() =>
  props.samples.samples
    .map((_, i) => buildTile(props.samples, i))
    .filter((tile) => tile.index !== props.selected),
);
const visible = computed(() => tiles.value.length >= MIN_WALL_TILES);
const ratio = computed(() => (props.samples.kind === 'compare' ? '4 / 3' : '4 / 5'));

function toggle(index: number) {
  const next = new Set(flipped.value);
  if (next.has(index)) next.delete(index);
  else next.add(index);
  flipped.value = next;
}

/** Every image here sits below the hero, so none is the LCP candidate. */
const BELOW_FOLD_LOADING = 'lazy';
</script>

<template>
  <section v-if="visible" id="results" class="wall" aria-labelledby="results-title">
    <header v-reveal="reveal()" class="wall__head">
      <p class="wall__eyebrow">Results</p>
      <h2 id="results-title" class="wall__title">
        {{ heading ?? 'Real outputs from the studio' }}
      </h2>
      <p class="wall__hint">
        Hover, or tap the corner button, to compare. Select a tile to load it above.
      </p>
    </header>

    <ul class="wall__grid" :style="{ '--tile-ratio': ratio }">
      <li v-for="(tile, i) in tiles" :key="tile.index" v-reveal="reveal(i * TILE_STAGGER_SECONDS)">
        <div
          class="tile"
          :class="{ 'is-flipped': flipped.has(tile.index), 'tile--cut': samples.kind === 'cutout' }"
        >
          <button
            type="button"
            class="tile__open"
            :aria-label="`Load in the viewer: ${tile.frontAlt}`"
            @click="emit('select', tile.index)"
          >
            <img
              class="tile__img tile__front"
              :src="tile.front"
              :alt="tile.frontAlt"
              :loading="BELOW_FOLD_LOADING"
              decoding="async"
            />
            <img
              v-if="tile.backSrc"
              class="tile__img tile__back"
              :src="tile.backSrc"
              alt=""
              :loading="BELOW_FOLD_LOADING"
              decoding="async"
            />
            <span
              v-if="tile.backText"
              class="tile__img tile__back tile__prompt"
              aria-hidden="true"
              >{{ tile.backText }}</span
            >
          </button>
          <button
            type="button"
            class="tile__flip"
            :aria-pressed="flipped.has(tile.index)"
            :aria-label="tile.toggleLabel"
            @click="toggle(tile.index)"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M7 7h11l-3-3M17 17H6l3 3" />
            </svg>
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
@use '../checkerboard';

$ease: cubic-bezier(0.16, 1, 0.3, 1);

.wall {
  position: relative;
  z-index: 1;
  max-width: 80rem;
  margin: 0 auto;
  padding: clamp(3rem, 7vw, 5rem) 1.5rem;
  display: grid;
  gap: clamp(1.5rem, 3vw, 2.5rem);
  border-top: 1px solid rgb(var(--tw-hairline));
}

.wall__eyebrow {
  margin: 0 0 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgb(var(--tw-accent));
}

.wall__title {
  margin: 0;
  max-width: 28rem;
  font-family: 'Young Serif', Georgia, serif;
  font-size: clamp(1.75rem, 3vw, 2.35rem);
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: -0.015em;
}

.wall__hint {
  margin: 0.75rem 0 0;
  font-size: 0.9375rem;
  color: rgb(var(--tw-ink-muted));
}

.wall__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tile {
  position: relative;
  aspect-ratio: var(--tile-ratio);
  border-radius: 1rem;
  overflow: hidden;
  background: rgb(var(--tw-surface-2));
  border: 1px solid rgb(var(--tw-hairline));
  transition: transform 0.2s $ease;

  &:hover {
    transform: translateY(-3px);
  }
  &:active {
    transform: scale(0.985);
  }
  &--cut {
    @include checkerboard.checkerboard;
  }
}

.tile__open {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;

  /* The native outline is painted under the positioned images; the ring is drawn by .tile::after. */
  &:focus-visible {
    outline: none;
  }
}

/* Inset ring above the images and inside the clipping frame, so it is instant and never cut off. */
.tile:has(.tile__open:focus-visible)::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 2;
  border-radius: inherit;
  box-shadow: inset 0 0 0 3px rgb(var(--tw-accent));
  pointer-events: none;
}

.tile__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.tile--cut .tile__front {
  object-fit: contain;
  padding: 6%;
}

.tile__back {
  opacity: 0;
  transition: opacity 0.25s $ease;
}

.tile:hover .tile__back,
.tile:has(.tile__open:focus-visible) .tile__back,
.tile.is-flipped .tile__back {
  opacity: 1;
}

.tile__prompt {
  display: block;
  padding: 1rem;
  overflow: hidden;
  text-align: left;
  font-family: 'Young Serif', Georgia, serif;
  font-size: 0.9375rem;
  line-height: 1.45;
  color: rgb(var(--tw-ink-primary));
  background: rgb(var(--tw-surface-1));
}

.tile__flip {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 0;
  border-radius: 9999px;
  color: rgb(240 232 220);
  background: rgb(9 7 5 / 0.62);
  backdrop-filter: blur(6px);
  cursor: pointer;
  transition:
    transform 0.18s $ease,
    opacity 0.18s $ease;

  &:hover {
    transform: scale(1.06);
  }
  &:active {
    transform: scale(0.94);
  }
  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
  &[aria-pressed='true'] {
    color: rgb(9 7 5);
    background: rgb(var(--tw-accent));
  }
}

@media (prefers-reduced-motion: reduce) {
  .tile,
  .tile__flip {
    transition: none;
  }

  .tile:hover,
  .tile:active,
  .tile__flip:hover,
  .tile__flip:active {
    transform: none;
  }

  .tile__back {
    transition-duration: 0.15s;
  }
}
</style>
