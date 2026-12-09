<script setup lang="ts">
import { computed, inject } from 'vue';

import { REVEAL_SCROLLER_KEY } from '@/directives/reveal';
import type { FeatureLandingCopy } from '@/utils/featureLandings';
import { FEATURE_SAMPLES, samplePreview, type SampledFeature } from '@/utils/featureSamples';

const props = defineProps<{
  pages: FeatureLandingCopy[];
}>();

const TILE_STAGGER_SECONDS = 0.08;
const revealScroller = inject(REVEAL_SCROLLER_KEY, null);
const reveal = (delay = 0) => ({ delay, scroller: revealScroller });

const tiles = computed(() =>
  props.pages.map((page) => {
    const samples = FEATURE_SAMPLES[page.feature as SampledFeature];
    const preview = samples ? samplePreview(samples, 0) : undefined;
    return { page, preview, isCutout: samples?.kind === 'cutout' };
  }),
);

/** Every image here sits below the hero, so none is the LCP candidate. */
const BELOW_FOLD_LOADING = 'lazy';
</script>

<template>
  <nav v-if="pages.length" class="more" aria-labelledby="more-title">
    <header v-reveal="reveal()" class="more__head">
      <p id="more-title" class="more__eyebrow">Also in the studio</p>
      <!-- Tools cost different credits now; what they share is the balance, not the price. -->
      <p class="more__sub">One credit balance for every tool. Same browser.</p>
    </header>

    <ul class="more__list">
      <li
        v-for="(tile, i) in tiles"
        :key="tile.page.path"
        v-reveal="reveal((i + 1) * TILE_STAGGER_SECONDS)"
      >
        <router-link :to="tile.page.path" class="more__link">
          <span class="more__media" :class="{ 'more__media--cut': tile.isCutout }">
            <img
              v-if="tile.preview"
              :src="tile.preview.src"
              alt=""
              :loading="BELOW_FOLD_LOADING"
              decoding="async"
            />
          </span>
          <span class="more__row">
            <span class="more__n" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
            <span class="more__label">{{ tile.page.navLabel }}</span>
          </span>
        </router-link>
      </li>
    </ul>
  </nav>
</template>

<style scoped lang="scss">
@use '../checkerboard';

$ease: cubic-bezier(0.16, 1, 0.3, 1);

.more {
  position: relative;
  z-index: 1;
  max-width: 80rem;
  margin: 0 auto;
  padding: clamp(2rem, 5vw, 3rem) 1.5rem clamp(4rem, 8vw, 6rem);
  display: grid;
  gap: 1.75rem;
}

.more__head {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.more__eyebrow {
  margin: 0;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgb(var(--tw-accent));
}

.more__sub {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.5;
  color: rgb(var(--tw-ink-muted));
}

.more__list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;

  @media (min-width: 900px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.more__link {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  text-decoration: none;
  color: rgb(var(--tw-ink-primary));
  border-radius: 1rem;

  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 4px;
  }

  &:hover .more__label,
  &:focus-visible .more__label {
    color: rgb(var(--tw-accent));
  }
  &:hover .more__media img {
    transform: scale(1.04);
  }
  &:active .more__media {
    transform: scale(0.98);
  }
}

.more__media {
  display: block;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: 1rem;
  background: rgb(var(--tw-surface-2));
  border: 1px solid rgb(var(--tw-hairline));
  transition: transform 0.18s $ease;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.4s $ease;
  }

  &--cut {
    @include checkerboard.checkerboard;

    img {
      object-fit: contain;
    }
  }
}

.more__row {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
}

.more__n {
  font-family: 'Young Serif', Georgia, serif;
  font-size: 0.95rem;
  color: rgb(var(--tw-ink-muted));
}

.more__label {
  font-family: 'Young Serif', Georgia, serif;
  font-size: 1.2rem;
  line-height: 1.25;
  transition: color 0.2s $ease;
}

@media (prefers-reduced-motion: reduce) {
  .more__media,
  .more__media img {
    transition: none;
  }

  .more__link:hover .more__media img,
  .more__link:active .more__media {
    transform: none;
  }
}
</style>
