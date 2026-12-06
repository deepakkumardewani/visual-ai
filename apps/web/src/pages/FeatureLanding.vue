<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { useRoute } from 'vue-router';

import AmbientCanvas from '@/components/Landing/AmbientCanvas.vue';
import FaqSection from '@/components/Landing/FaqSection.vue';
import FeatureClosingCta from '@/components/Landing/FeatureClosingCta.vue';
import FeatureLandingHero from '@/components/Landing/FeatureLandingHero.vue';
import FeatureLandingIntro from '@/components/Landing/FeatureLandingIntro.vue';
import FeatureLandingMore from '@/components/Landing/FeatureLandingMore.vue';
import FeatureResultsWall from '@/components/Landing/FeatureResultsWall.vue';
import FeatureLandingSteps from '@/components/Landing/FeatureLandingSteps.vue';
import LandingFooter from '@/components/Landing/LandingFooter.vue';
import LandingNav from '@/components/Landing/LandingNav.vue';
import { scrollToSection, useLenis } from '@/composables/useLenis';
import { usePageSeo } from '@/composables/usePageSeo';
import {
  formatCreditsRange,
  standardUpscaleCreditRange,
  transformCreditsLabel,
} from '@/utils/creditCopy';
import { featureLandingByPath, otherFeatureLandings } from '@/utils/featureLandings';
import { FEATURE_SAMPLES, samplePreview, type SampledFeature } from '@/utils/featureSamples';
import { FeatureType } from '@/types';
import { featureNavLinks } from '@/utils/landing';
import { breadcrumbJsonLd, faqPageJsonLd } from '@/utils/seo';

const route = useRoute();
const landing = computed(() => featureLandingByPath(route.path));
const samples = computed(() =>
  landing.value ? FEATURE_SAMPLES[landing.value.feature as SampledFeature] : undefined,
);
/** The sample shown in the hero stage; thumbnails and results tiles both set it. */
const selectedSample = ref(0);
const hero = useTemplateRef<InstanceType<typeof FeatureLandingHero>>('hero');
const closingImage = computed(() =>
  samples.value ? samplePreview(samples.value, 0).src : undefined,
);

const COST_LABEL: Partial<Record<FeatureType, () => string>> = {
  [FeatureType.UPSCALE]: () => formatCreditsRange(standardUpscaleCreditRange()),
  [FeatureType.COLORIZE]: () => transformCreditsLabel('colorize'),
  [FeatureType.REVIVE]: () => transformCreditsLabel('revive'),
  [FeatureType.REMOVE_BG]: () => transformCreditsLabel('remove_bg'),
};
const costLabel = computed(() => {
  const page = landing.value;
  return page ? (COST_LABEL[page.feature]?.() ?? 'From 1 credit') : '';
});
const costLine = computed(() => `${costLabel.value} per image, free daily credits, no card`);

watch(
  () => route.path,
  () => (selectedSample.value = 0),
);

function loadSample(index: number) {
  selectedSample.value = index;
  // The wall drops the chosen tile, so the focused button unmounts; hand focus to the stage.
  scrollToSection('#feature-stage', { onComplete: () => hero.value?.focusSelected() });
}
const morePages = computed(() => otherFeatureLandings(route.path));

const jsonLd = computed(() => {
  const page = landing.value;
  if (!page) return [];
  return [
    breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: page.h1, path: page.path },
    ]),
    faqPageJsonLd(page.faqs),
  ];
});

useLenis();

usePageSeo(() => {
  const page = landing.value;
  if (!page) {
    return {
      title: 'Visual AI',
      description: 'AI image studio',
      path: route.path,
      robots: 'noindex, follow',
    };
  }
  return {
    title: page.title,
    description: page.description,
    path: page.path,
    jsonLd: jsonLd.value,
  };
});
</script>

<template>
  <div v-if="landing" class="fl">
    <AmbientCanvas />
    <LandingNav :links="featureNavLinks(landing.feature)" />
    <main>
      <FeatureLandingHero
        ref="hero"
        v-model:selected="selectedSample"
        :landing="landing"
        :samples="samples"
        :cost-label="costLabel"
      />
      <FeatureLandingIntro :definition="landing.definition" :handles="landing.handles" />
      <FeatureLandingSteps
        :heading="landing.howHeading"
        :section-id="`how-${landing.feature}`"
        :heading-id="`how-${landing.feature}-heading`"
        :steps="landing.steps"
      />
      <FeatureResultsWall
        v-if="samples"
        :samples="samples"
        :selected="selectedSample"
        @select="loadSample"
      />
      <FaqSection :faqs="landing.faqs" heading="Questions people ask" />
      <FeatureClosingCta
        :cta-label="landing.ctaLabel"
        :create-path="landing.createPath"
        :cost-line="costLine"
        :image-src="closingImage"
      />
      <FeatureLandingMore :pages="morePages" />
    </main>
    <LandingFooter />
  </div>
</template>

<style scoped lang="scss">
.fl {
  position: relative;
  min-height: 100dvh;
  background: rgb(var(--tw-canvas));
  color: rgb(var(--tw-ink-primary));
  font-family: 'Source Sans 3', system-ui, sans-serif;
  overflow-x: hidden;
}
</style>
