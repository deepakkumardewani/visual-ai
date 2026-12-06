<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';

import { useReducedMotion } from '@/composables/useReducedMotion';

defineProps<{
  /** Anchor target for the nav's "How it works" link. */
  sectionId: string;
  heading: string;
  headingId: string;
  steps: string[];
}>();

const VISIBLE_RATIO = 0.35;
const STAGGER_SECONDS = 0.08;

const reduced = useReducedMotion();
const rail = useTemplateRef<HTMLElement>('rail');
/** Armed hides the rail until it scrolls in; without JS, or with reduced motion, it stays drawn. */
const armed = ref(false);
const drawn = ref(false);
let observer: IntersectionObserver | null = null;

onMounted(() => {
  if (reduced.value || !rail.value) return;
  armed.value = true;
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      drawn.value = true;
      observer?.disconnect();
    },
    { threshold: VISIBLE_RATIO },
  );
  observer.observe(rail.value);
});

onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <section :id="sectionId" class="how" :aria-labelledby="headingId">
    <header v-reveal class="how__head">
      <p class="how__eyebrow">In the studio</p>
      <h2 :id="headingId" class="how__title">{{ heading }}</h2>
    </header>

    <ol
      ref="rail"
      v-reveal="{ delay: STAGGER_SECONDS }"
      class="how__list"
      :class="{ 'is-armed': armed, 'is-drawn': drawn }"
    >
      <li v-for="(step, i) in steps" :key="i" class="how__step" :style="{ '--i': i }">
        <span class="how__n" aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
        <p class="how__text">{{ step }}</p>
      </li>
    </ol>
  </section>
</template>

<style scoped lang="scss">
$ease: cubic-bezier(0.16, 1, 0.3, 1);
$draw-seconds: 0.4s;
$step-delay: 0.1s;

.how {
  position: relative;
  z-index: 1;
  max-width: 80rem;
  margin: 0 auto;
  padding: clamp(3rem, 7vw, 5.5rem) 1.5rem;
  display: grid;
  gap: clamp(2rem, 4vw, 3.5rem);
  border-top: 1px solid rgb(var(--tw-hairline));
}

.how__eyebrow {
  margin: 0 0 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgb(var(--tw-accent));
}

.how__title {
  margin: 0;
  max-width: 36rem;
  font-family: 'Young Serif', Georgia, serif;
  font-size: clamp(1.75rem, 3vw, 2.35rem);
  font-weight: 400;
  line-height: 1.15;
  letter-spacing: -0.015em;
  text-wrap: balance;
}

/* Rail: vertical on mobile, horizontal from 720px. The copper line sits over the hairline. */
.how__list {
  position: relative;
  display: grid;
  gap: 2rem;
  margin: 0;
  padding: 0 0 0 1.75rem;
  list-style: none;

  &::before,
  &::after {
    content: '';
    position: absolute;
    left: 0;
    top: 0.5rem;
    bottom: 0.5rem;
    width: 2px;
    transform-origin: top;
  }
  &::before {
    background: rgb(var(--tw-hairline));
  }
  &::after {
    background: rgb(var(--tw-accent));
    transition: transform $draw-seconds $ease;
  }

  @media (min-width: 720px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 2.25rem;
    padding: 1.75rem 0 0;

    &::before,
    &::after {
      inset: 0 0 auto 0;
      width: auto;
      height: 2px;
      transform-origin: left;
    }
  }
}

.how__list.is-armed::after {
  transform: scale(0);
}
.how__list.is-armed.is-drawn::after {
  transform: scale(1);
}

.how__step {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.how__n {
  font-family: 'Young Serif', Georgia, serif;
  font-size: 1.75rem;
  line-height: 1;
  color: rgb(var(--tw-accent));
}

.how__list.is-armed .how__n {
  color: rgb(var(--tw-ink-faint));
  transition: color 0.3s $ease;
  transition-delay: calc(var(--i) * #{$step-delay});
}
.how__list.is-armed.is-drawn .how__n {
  color: rgb(var(--tw-accent));
}

.how__text {
  margin: 0;
  max-width: 28rem;
  font-size: 1rem;
  line-height: 1.65;
  color: rgb(var(--tw-ink-muted));
}

@media (prefers-reduced-motion: reduce) {
  .how__list::after,
  .how__n {
    transition: none;
  }
}
</style>
