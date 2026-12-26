<script setup lang="ts">
/** Live sleeve under the composer: picks redraw the cover, the prompt sets the title. */
import { computed } from 'vue';

import { previewTitle, type MusicPicks } from '@/components/Music/musicPicks';

import { artworkDataUrl } from '@/utils/coverArt';

const props = defineProps<{ prompt: string; picks: MusicPicks; lengthLabel: string }>();

const tags = computed(() => [...props.picks.moods, ...props.picks.genres, props.lengthLabel]);
const title = computed(() => previewTitle(props.prompt) || 'Untitled track');
/** Typing must not flicker the cover, so only the picks seed it. */
const artwork = computed(() => artworkDataUrl(tags.value.join('|'), 'music'));
</script>

<template>
  <section
    aria-label="Sleeve preview"
    class="tw-grid tw-grid-cols-[5.25rem_minmax(0,1fr)] tw-items-center tw-gap-3.5 tw-rounded-2xl tw-bg-surface-1 tw-p-4 tw-ring-1 tw-ring-inset tw-ring-hairline sm:tw-grid-cols-[7.5rem_minmax(0,1fr)] sm:tw-gap-[1.125rem]"
    data-testid="sleeve-preview"
  >
    <span
      class="tw-relative tw-aspect-square tw-overflow-hidden tw-rounded-xl tw-shadow-sm"
      aria-hidden="true"
    >
      <Transition name="sleeve">
        <img
          :key="artwork"
          :src="artwork"
          alt=""
          class="tw-absolute tw-inset-0 tw-size-full tw-object-cover"
        />
      </Transition>
    </span>
    <div class="tw-min-w-0">
      <p
        class="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-tracking-widest tw-text-ink-muted"
      >
        Sleeve preview
      </p>
      <p
        class="tw-m-0 tw-mb-2 tw-mt-1.5 tw-line-clamp-2 tw-break-words tw-font-display tw-text-lg tw-leading-tight tw-text-ink-primary sm:tw-text-[1.375rem]"
      >
        {{ title }}
      </p>
      <ul class="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-1.5 tw-p-0">
        <li
          v-for="tag in tags"
          :key="tag"
          class="tw-rounded-full tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-text-ink tw-ring-1 tw-ring-inset tw-ring-hairline"
        >
          {{ tag }}
        </li>
      </ul>
      <p class="tw-m-0 tw-mt-2.5 tw-text-[0.8125rem] tw-leading-normal tw-text-ink-muted">
        Your picks shape this preview. The finished track gets its own sleeve.
      </p>
    </div>
  </section>
</template>

<style scoped lang="scss">
/* music-studio M20: old and new covers cross-fade. */
.sleeve-enter-active,
.sleeve-leave-active {
  transition: opacity var(--tw-duration-slow) var(--tw-ease-out-expo);
}

.sleeve-enter-from,
.sleeve-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .sleeve-enter-active,
  .sleeve-leave-active {
    transition: none;
  }
}
</style>
