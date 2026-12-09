<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';

import StudioPlaceholder from '@/components/Studio/StudioPlaceholder.vue';
import type { StudioAccent } from '@/components/Studio/StudioShell.vue';
import { usePageSeo } from '@/composables/usePageSeo';

import { useFlagsStore } from '@/stores/flags';

import { COMING_SOON_ROUTE } from '@/router/flagGuard';
import { comingSoonEntries } from '@/utils/comingSoon';

const route = useRoute();
const flagsStore = useFlagsStore();

const posterFor = (flagKey: string) => `/intro/coming-soon-${flagKey}.webp`;

// The route guard only lets valid, still-off flags reach this page, so the entry always exists.
const entry = computed(() =>
  comingSoonEntries(() => false).find((item) => item.flagKey === route.params.flag),
);

/** The other tools still on the way, so the page points somewhere instead of dead-ending. */
const others = computed(() =>
  comingSoonEntries(flagsStore.isEnabled).filter((item) => item.flagKey !== entry.value?.flagKey),
);

const studio = computed<StudioAccent>(() => {
  const key = entry.value?.flagKey;
  if (key === 'video' || key === 'song' || key === 'music' || key === 'speech') return key;
  return 'tools';
});

usePageSeo({
  title: 'Coming soon – Visual AI',
  description: 'This Visual AI studio is still being built.',
  path: '/',
  robots: 'noindex, follow',
});
</script>

<template>
  <template v-if="entry">
    <StudioPlaceholder
      :studio="studio"
      :label="entry.label"
      :tagline="entry.tagline"
      :poster="posterFor(entry.flagKey)"
    />
    <section
      v-if="others.length > 0"
      data-testid="coming-soon-others"
      aria-labelledby="coming-soon-others-title"
      class="tw-mx-auto tw-w-full tw-max-w-6xl tw-px-4 tw-pb-10 lg:tw-px-6"
    >
      <h2
        id="coming-soon-others-title"
        class="tw-m-0 tw-mb-4 tw-text-eyebrow tw-font-semibold tw-uppercase tw-text-ink-muted"
      >
        Also on the way
      </h2>
      <ul class="tw-m-0 tw-grid tw-list-none tw-grid-cols-2 tw-gap-3 tw-p-0 md:tw-grid-cols-4">
        <li v-for="item in others" :key="item.flagKey">
          <router-link
            :to="{ name: COMING_SOON_ROUTE, params: { flag: item.flagKey } }"
            class="other-card tw-group tw-flex tw-h-full tw-flex-col tw-gap-2 tw-rounded-xl tw-border tw-border-hairline tw-bg-surface-1 tw-overflow-hidden tw-p-0 tw-no-underline tw-transition-[transform,border-color] tw-duration-base hover:-tw-translate-y-0.5 hover:tw-border-accent/40 active:tw-translate-y-0 active:tw-scale-[0.98] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:tw-transition-none motion-reduce:hover:tw-translate-y-0 motion-reduce:active:tw-scale-100"
          >
            <img
              :src="posterFor(item.flagKey)"
              alt=""
              width="960"
              height="600"
              decoding="async"
              class="tw-h-auto tw-w-full"
            />
            <span class="tw-px-3 tw-pb-3 tw-text-body-sm tw-font-semibold tw-text-ink-primary">
              {{ item.label }}
            </span>
          </router-link>
        </li>
      </ul>
    </section>
  </template>
</template>
