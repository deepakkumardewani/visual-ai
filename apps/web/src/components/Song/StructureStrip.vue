<script setup lang="ts">
/** The whole song at a glance: one tag per part, jumping to it, ending in "+" (R89). */
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { computed, onMounted, reactive, useTemplateRef, watch } from 'vue';

import AddSectionMenu from '@/components/Song/AddSectionMenu.vue';
import { SECTION_RULE_CLASS, UNTYPED_RULE_CLASS } from '@/components/Song/songPresets';

import type { LyricsSection, LyricsSectionType } from '@/composables/useLyricsSections';
import { useReducedMotion } from '@/composables/useReducedMotion';

const props = defineProps<{
  sections: readonly LyricsSection[];
  /** Id of the part being written; its tag is filled and kept in view. */
  activeId?: string;
}>();

defineEmits<{ select: [id: string]; add: [type: LyricsSectionType] }>();

/** Sub-pixel scroll offsets still count as "at the edge". */
const EDGE_TOLERANCE_PX = 1;

const scroller = useTemplateRef<HTMLElement>('scroller');
const reducedMotion = useReducedMotion();
const hidden = reactive({ before: false, after: false });

/** Empty lyrics are one blank untagged block, which is not a part of the song yet. */
const parts = computed(() => {
  const [first, ...rest] = props.sections;
  const isBlank = first && !rest.length && !first.type && !first.body.trim();
  return isBlank ? [] : props.sections;
});
const partIds = computed(() => parts.value.map(({ id }) => id).join());

function ruleClass(type: LyricsSectionType | null): string {
  return type ? SECTION_RULE_CLASS[type] : UNTYPED_RULE_CLASS;
}

function toneClass(type: LyricsSectionType | null): string {
  if (type === 'chorus') return 'tw-text-studio-accent tw-ring-accent/50';
  return type === 'bridge' ? 'tw-text-ink tw-ring-gold' : 'tw-text-ink tw-ring-hairline';
}

function measureEdges() {
  const el = scroller.value;
  if (!el) return;
  hidden.before = el.scrollLeft > EDGE_TOLERANCE_PX;
  hidden.after = el.scrollLeft + el.clientWidth < el.scrollWidth - EDGE_TOLERANCE_PX;
}

/** Scrolls the strip only; scrollIntoView would also move the page. */
function revealActive(behavior: ScrollBehavior) {
  const el = scroller.value;
  if (!el || el.scrollWidth <= el.clientWidth) return;
  const tag = el.querySelector<HTMLElement>('[aria-current="true"]');
  if (!tag) return;
  el.scrollTo({
    left: tag.offsetLeft - (el.clientWidth - tag.offsetWidth) / 2,
    behavior,
  });
}

function sync(behavior: ScrollBehavior) {
  revealActive(behavior);
  measureEdges();
}

onMounted(() => sync('instant'));
watch([() => props.activeId, partIds], () => sync(reducedMotion.value ? 'instant' : 'smooth'), {
  flush: 'post',
});
useEventListener(scroller, 'scroll', measureEdges, { passive: true });
useResizeObserver(scroller, () => sync('instant'));
</script>

<template>
  <nav
    aria-label="Song structure"
    class="tw-flex tw-items-center tw-gap-1.5 sm:tw-flex-wrap"
    data-testid="structure-strip"
  >
    <!-- Phones: a swipeable row whose padding keeps focus rings and 44px hit areas unclipped. -->
    <div
      v-if="parts.length"
      ref="scroller"
      class="strip no-scrollbar tw-flex tw-items-center tw-gap-1.5 sm:tw-contents max-sm:tw-relative max-sm:-tw-my-2 max-sm:-tw-ml-1 max-sm:tw-min-w-0 max-sm:tw-overflow-x-auto max-sm:tw-px-1 max-sm:tw-py-2"
      :class="{ 'strip--before': hidden.before, 'strip--after': hidden.after }"
    >
      <button
        v-for="(part, index) in parts"
        :key="part.id"
        type="button"
        class="tw-group/part tw-relative tw-isolate tw-inline-flex tw-h-7 tw-max-w-full tw-shrink-0 tw-items-center tw-gap-1.5 tw-whitespace-nowrap tw-rounded-chip tw-border-0 tw-bg-transparent tw-pl-2 tw-pr-2.5 tw-text-[0.78125rem] tw-font-semibold tw-ring-1 tw-ring-inset tw-transition-transform tw-duration-studio-fast tw-ease-studio-out-expo before:tw-absolute before:tw-inset-0 before:-tw-z-20 before:tw-rounded-[inherit] before:tw-bg-surface-2 before:tw-opacity-0 before:tw-transition-opacity before:tw-duration-studio-fast before:tw-ease-studio-out-expo before:tw-content-[''] after:tw-absolute after:-tw-inset-y-0.5 after:tw-inset-x-0 after:tw-content-[''] max-sm:after:-tw-inset-y-2 hover:before:tw-opacity-100 active:tw-scale-95 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-accent aria-[current=true]:tw-text-canvas aria-[current=true]:tw-ring-0 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:before:tw-transition-none"
        :class="toneClass(part.type)"
        :aria-label="`${part.label}, part ${index + 1} of ${parts.length}`"
        :aria-current="part.id === activeId ? 'true' : undefined"
        :title="part.label"
        data-testid="structure-tag"
        @click="$emit('select', part.id)"
      >
        <span
          class="tw-absolute tw-inset-0 -tw-z-10 tw-rounded-[inherit] tw-bg-ink tw-opacity-0 tw-transition-opacity tw-duration-studio-fast tw-ease-studio-out-expo group-aria-[current=true]/part:tw-opacity-100 motion-reduce:tw-transition-none"
          aria-hidden="true"
        />
        <span
          class="tw-h-3.5 tw-w-0.5 tw-shrink-0 tw-rounded-full"
          :class="ruleClass(part.type)"
          aria-hidden="true"
        />
        <span class="tw-min-w-0 tw-truncate max-sm:tw-max-w-40">{{ part.label }}</span>
      </button>
    </div>
    <AddSectionMenu :show-label="!parts.length" @add="$emit('add', $event)" />
  </nav>
</template>

<style scoped lang="scss">
/* Fades an edge only while more of the song is hidden past it. */
.strip {
  --fade-before: 0rem;
  --fade-after: 0rem;

  scroll-padding-inline: 2rem;
  mask-image: linear-gradient(
    to right,
    transparent,
    black var(--fade-before),
    black calc(100% - var(--fade-after)),
    transparent
  );
}

.strip--before {
  --fade-before: 1.75rem;
}

.strip--after {
  --fade-after: 1.75rem;
}
</style>
