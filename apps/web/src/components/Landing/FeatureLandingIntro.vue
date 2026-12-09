<script setup lang="ts">
import { inject } from 'vue';

import { REVEAL_SCROLLER_KEY } from '@/directives/reveal';

defineProps<{
  definition: string;
  handles: readonly [string, string, string];
}>();

const HANDLE_STAGGER_SECONDS = 0.08;
const revealScroller = inject(REVEAL_SCROLLER_KEY, null);
const reveal = (delay = 0) => ({ delay, scroller: revealScroller });
</script>

<template>
  <section class="short" aria-labelledby="short-title">
    <div v-reveal="reveal()" class="short__def">
      <h2 id="short-title" class="short__eyebrow">In short</h2>
      <p class="short__text">{{ definition }}</p>
    </div>

    <div class="short__handles">
      <h2 class="short__eyebrow">What it handles</h2>
      <ol class="short__list">
        <li
          v-for="(item, i) in handles"
          :key="item"
          v-reveal="reveal((i + 1) * HANDLE_STAGGER_SECONDS)"
          class="short__item"
        >
          <span class="short__n" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
          <span class="short__label">{{ item }}</span>
        </li>
      </ol>
    </div>
  </section>
</template>

<style scoped lang="scss">
.short {
  position: relative;
  z-index: 1;
  max-width: 80rem;
  margin: 0 auto;
  padding: clamp(2.5rem, 6vw, 4.5rem) 1.5rem;
  display: grid;
  gap: clamp(2rem, 4vw, 3rem);
  border-top: 1px solid rgb(var(--tw-hairline));

  @media (min-width: 900px) {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    gap: clamp(3rem, 6vw, 5rem);
  }
}

.short__eyebrow {
  margin: 0 0 1rem;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgb(var(--tw-accent));
}

.short__text {
  margin: 0;
  max-width: 40rem;
  font-family: 'Young Serif', Georgia, serif;
  font-size: clamp(1.2rem, 2vw, 1.55rem);
  line-height: 1.5;
  color: rgb(var(--tw-ink-primary));
}

.short__list {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid rgb(var(--tw-hairline));
}

.short__item {
  display: flex;
  align-items: baseline;
  gap: 1rem;
  padding: 1rem 0;
  border-bottom: 1px solid rgb(var(--tw-hairline));
}

.short__n {
  min-width: 1.75rem;
  font-family: 'Young Serif', Georgia, serif;
  font-size: 0.95rem;
  color: rgb(var(--tw-accent));
}

.short__label {
  font-size: 1.0625rem;
  line-height: 1.4;
  color: rgb(var(--tw-ink-primary));
}
</style>
