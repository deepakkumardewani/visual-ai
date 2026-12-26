<script setup lang="ts">
/** Collapsible style tags over the song's style text, which stays the single source of truth (R25). */
import { computed, ref, useId } from 'vue';

import PickChip from '@/components/Music/PickChip.vue';
import {
  describeSound,
  fitsStyleTag,
  hasStyleTag,
  INLINE_STYLE_TAG_COUNT,
  SONG_STYLE_TAGS,
  STYLE_LIMIT_REASON,
  toggleStyleTag,
} from '@/components/Song/songPresets';

import { useSessionCollapsed } from '@/composables/useLyricsSections';

const props = defineProps<{
  /** Start screen: rests closed, so Generate stays in reach. Remembered apart from the docked panel. */
  hero?: boolean;
}>();

const style = defineModel<string>({ required: true });

const SEARCH_LABEL = `Search ${SONG_STYLE_TAGS.length} styles`;

const panelId = useId();
const isCollapsed = useSessionCollapsed(props.hero ? 'styles-hero' : 'styles', props.hero);
const query = ref('');

const sound = computed(() => describeSound(style.value));

const visibleTags = computed(() => {
  const needle = query.value.trim().toLowerCase();
  if (needle) return SONG_STYLE_TAGS.filter(({ name }) => name.toLowerCase().includes(needle));
  // Tags found by search join the resting row while in use, so every active one stays visible.
  return SONG_STYLE_TAGS.filter(
    ({ name }, index) => index < INLINE_STYLE_TAG_COUNT || hasStyleTag(style.value, name),
  );
});

function blockedReason(name: string): string | undefined {
  const canToggle = hasStyleTag(style.value, name) || fitsStyleTag(style.value, name);
  return canToggle ? undefined : STYLE_LIMIT_REASON;
}
</script>

<template>
  <section
    class="tw-rounded-2xl tw-bg-surface-1 tw-ring-1 tw-ring-inset tw-ring-hairline"
    :aria-labelledby="`${panelId}-title`"
    data-testid="styles-panel"
  >
    <h2 class="tw-m-0 tw-font-body tw-text-sm">
      <button
        type="button"
        class="tw-group/styles tw-relative tw-isolate tw-flex tw-min-h-11 tw-w-full tw-items-center tw-gap-2.5 tw-rounded-2xl tw-border-0 tw-bg-transparent tw-py-2.5 tw-pl-[1.125rem] tw-pr-3.5 tw-text-left before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] hover:before:tw-opacity-60 active:before:tw-opacity-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent motion-reduce:before:tw-transition-none"
        :aria-expanded="!isCollapsed"
        :aria-controls="panelId"
        data-testid="styles-toggle"
        @click="isCollapsed = !isCollapsed"
      >
        <span :id="`${panelId}-title`" class="tw-font-semibold tw-text-ink-primary">Styles</span>
        <span
          class="tw-min-w-0 tw-flex-1 tw-truncate tw-text-[0.8125rem] tw-font-normal tw-text-ink-muted"
          :title="sound || undefined"
          data-testid="styles-sound"
          >{{ sound ? `Your sound: ${sound}` : 'Your sound: pick a few tags' }}</span
        >
        <svg
          class="tw-size-4 tw-shrink-0 tw-text-ink-primary tw-transition-transform tw-duration-studio-base tw-ease-studio-out-expo group-aria-expanded/styles:tw-rotate-180 motion-reduce:tw-transition-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7 10l5 5 5-5" />
        </svg>
      </button>
    </h2>

    <Transition
      enter-active-class="tw-transition-opacity tw-duration-studio-base tw-ease-studio-out-expo motion-reduce:tw-duration-fast"
      enter-from-class="tw-opacity-0"
    >
      <div
        v-show="!isCollapsed"
        :id="panelId"
        class="tw-flex tw-flex-col tw-gap-3 tw-px-[1.125rem] tw-pb-4 tw-pt-1"
      >
        <input
          v-model="query"
          type="search"
          :aria-label="SEARCH_LABEL"
          :placeholder="SEARCH_LABEL"
          class="tw-h-11 tw-w-full tw-rounded-full tw-border tw-border-solid tw-border-hairline tw-bg-canvas tw-px-4 tw-text-body-sm tw-text-ink-primary placeholder:tw-text-ink-muted focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent md:tw-h-9"
          data-testid="styles-search"
        />
        <div
          v-if="visibleTags.length"
          role="group"
          aria-label="Style tags"
          class="tw-flex tw-flex-wrap tw-gap-1.5 max-sm:tw-gap-y-4 max-sm:tw-py-1 max-sm:[&>*]:after:!-tw-inset-y-2"
        >
          <PickChip
            v-for="tag in visibleTags"
            :key="tag.name"
            :label="tag.name"
            :tint="tag.tint"
            :selected="hasStyleTag(style, tag.name)"
            :blocked-reason="blockedReason(tag.name)"
            data-testid="styles-tag"
            @toggle="style = toggleStyleTag(style, tag.name)"
          />
        </div>
        <p v-else class="tw-m-0 tw-py-1 tw-text-body-sm tw-text-ink-muted" role="status">
          No style matches "{{ query.trim() }}". You can still type it as your style.
        </p>
      </div>
    </Transition>
  </section>
</template>
