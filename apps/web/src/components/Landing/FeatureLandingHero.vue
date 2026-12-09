<script setup lang="ts">
import { useTemplateRef } from 'vue';

import FeatureStage from '@/components/Landing/FeatureStage.vue';
import LandingButton from '@/components/Landing/LandingButton.vue';

import type { FeatureLandingCopy } from '@/utils/featureLandings';
import type { FeatureSamples } from '@/utils/featureSamples';

defineProps<{
  landing: FeatureLandingCopy;
  samples: FeatureSamples | undefined;
  /** Real per-image cost, e.g. "2 credits". */
  costLabel: string;
}>();

const selected = defineModel<number>('selected', { default: 0 });
const stage = useTemplateRef<InstanceType<typeof FeatureStage>>('stage');

defineExpose({ focusSelected: () => stage.value?.focusSelected() });
</script>

<template>
  <header class="hero">
    <nav class="hero__crumbs" aria-label="Breadcrumb">
      <ol>
        <li><router-link to="/">Home</router-link></li>
        <li aria-current="page">{{ landing.keyword }}</li>
      </ol>
    </nav>

    <div class="hero__copy">
      <p class="hero__eyebrow hero__rise">
        <span class="hero__dot" aria-hidden="true"></span>
        {{ landing.keyword }}
      </p>
      <h1 class="hero__h1">{{ landing.h1 }}</h1>
      <p class="hero__lede hero__rise">{{ landing.lede }}</p>
      <div class="hero__ctas hero__rise">
        <LandingButton :to="landing.createPath" size="lg">{{ landing.ctaLabel }}</LandingButton>
        <LandingButton to="/pricing" variant="ghost" size="lg">See credit packs</LandingButton>
      </div>
      <p class="hero__trust hero__rise">{{ costLabel }} per image, free daily credits, no card</p>
    </div>

    <div v-if="samples" id="feature-stage" class="hero__media">
      <FeatureStage
        ref="stage"
        v-model:selected="selected"
        :samples="samples"
        :hint-key="landing.feature"
      />
    </div>
  </header>
</template>

<style scoped lang="scss">
.hero {
  position: relative;
  z-index: 1;
  max-width: 80rem;
  margin: 0 auto;
  padding: clamp(5.5rem, 8vw, 7rem) 1.5rem clamp(3rem, 6vw, 5rem);
  display: grid;
  gap: 1.5rem clamp(2rem, 5vw, 4.5rem);
  align-items: center;
  grid-template-columns: minmax(0, 1fr);
  grid-template-areas:
    'crumbs'
    'copy'
    'media';

  @media (min-width: 960px) {
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    grid-template-areas:
      'crumbs crumbs'
      'copy media';
  }
}

.hero__crumbs {
  grid-area: crumbs;
}

.hero__crumbs ol {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.8125rem;
  color: rgb(var(--tw-ink-muted));
}

.hero__crumbs li:not(:last-child)::after {
  content: '/';
  margin-left: 0.5rem;
  opacity: 0.45;
}

.hero__crumbs a {
  color: inherit;
  border-radius: 0.25rem;
  transition: color 0.15s cubic-bezier(0.16, 1, 0.3, 1);

  &:hover {
    color: rgb(var(--tw-ink-primary));
  }
  &:active {
    opacity: 0.7;
  }
  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 3px;
  }
}

.hero__copy {
  grid-area: copy;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0;
}

.hero__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 1.25rem;
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgb(var(--tw-accent));
}

.hero__dot {
  width: 0.4375rem;
  height: 0.4375rem;
  border-radius: 9999px;
  background: rgb(var(--tw-accent));
  box-shadow: 0 0 0 4px rgb(var(--tw-accent) / 0.18);
}

.hero__h1 {
  margin: 0;
  max-width: 22ch;
  font-family: 'Young Serif', Georgia, serif;
  font-size: clamp(2.15rem, 3.8vw, 3.1rem);
  font-weight: 400;
  line-height: 1.12;
  letter-spacing: -0.02em;
  color: rgb(var(--tw-ink-primary));
}

.hero__lede {
  margin: 1.25rem 0 0;
  max-width: 32rem;
  font-size: clamp(1.05rem, 1.5vw, 1.2rem);
  line-height: 1.55;
  color: rgb(var(--tw-ink-secondary));
}

.hero__ctas {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem 1rem;
  margin-top: 2rem;
}

.hero__trust {
  margin: 1.25rem 0 0;
  font-size: 0.875rem;
  color: rgb(var(--tw-ink-muted));
}

.hero__media {
  grid-area: media;
  min-width: 0;
  /* Clears the fixed landing nav when a results tile scrolls back to the stage. */
  scroll-margin-top: calc(var(--app-header-h, 4.75rem) + 1rem);
}

/* Entrance: CSS only and motion-safe, so the H1 and all copy are visible without JS or motion. */
@media (prefers-reduced-motion: no-preference) {
  .hero__rise {
    animation: hero-rise 0.4s cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .hero__eyebrow {
    animation-delay: 60ms;
  }
  .hero__lede {
    animation-delay: 120ms;
  }
  .hero__ctas {
    animation-delay: 180ms;
  }
  .hero__trust {
    animation-delay: 240ms;
  }
  .hero__media {
    animation: hero-stage 0.4s cubic-bezier(0.16, 1, 0.3, 1) 100ms both;
  }
}

@keyframes hero-rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}

@keyframes hero-stage {
  from {
    opacity: 0;
    transform: scale(0.98);
  }
}
</style>
