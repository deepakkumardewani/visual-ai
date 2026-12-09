<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue';

import BeforeAfter from '@/components/Landing/BeforeAfter.vue';
import { useSliderHint } from '@/composables/useSliderHint';
import { framingTransform, samplePreview, type FeatureSamples } from '@/utils/featureSamples';

const props = defineProps<{
  samples: FeatureSamples;
  /** Keys the one-time slider hint so it plays once per tool per session. */
  hintKey: string;
}>();

const selected = defineModel<number>('selected', { default: 0 });

interface Backdrop {
  id: 'grid' | 'surface' | 'copper';
  label: string;
}

const BACKDROPS: Backdrop[] = [
  { id: 'grid', label: 'Transparent' },
  { id: 'surface', label: 'Plain' },
  { id: 'copper', label: 'Brand colour' },
];
const STAGE_KIND_LABEL: Record<FeatureSamples['kind'], string> = {
  compare: 'Choose a sample photo',
  cutout: 'Choose a sample photo',
  prompt: 'Choose a sample prompt',
};

const backdrop = ref<Backdrop['id']>('grid');
const root = useTemplateRef<HTMLElement>('root');
const compare = ref<InstanceType<typeof BeforeAfter> | null>(null);
const thumbs = ref<HTMLButtonElement[]>([]);

const count = computed(() => props.samples.samples.length);
const current = computed(() => {
  const set = props.samples;
  const i = Math.min(selected.value, set.samples.length - 1);
  if (set.kind === 'compare') return { kind: 'compare' as const, item: set.samples[i] };
  if (set.kind === 'cutout') return { kind: 'cutout' as const, item: set.samples[i] };
  return { kind: 'prompt' as const, item: set.samples[i] };
});
const thumbItems = computed(() =>
  Array.from({ length: count.value }, (_, i) => samplePreview(props.samples, i)),
);

useSliderHint({
  target: root,
  setValue: (percent) => compare.value?.setValue(percent),
  key: props.hintKey,
  enabled: () => props.samples.kind === 'compare',
});

async function select(index: number, focus = false) {
  selected.value = index;
  if (!focus) return;
  await nextTick();
  thumbs.value[index]?.focus();
}

/** Moves focus to the chosen thumb without scrolling, e.g. after a results tile swaps the stage. */
async function focusSelected() {
  await nextTick();
  thumbs.value[selected.value]?.focus({ preventScroll: true });
}

defineExpose({ focusSelected });

const KEY_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

function onThumbKey(event: KeyboardEvent) {
  const total = count.value;
  let next: number | null = null;
  if (event.key in KEY_STEP) next = (selected.value + KEY_STEP[event.key] + total) % total;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = total - 1;
  if (next === null) return;
  event.preventDefault();
  void select(next, true);
}
</script>

<template>
  <div ref="root" class="stage" data-stage>
    <div class="stage__frame" :class="`stage__frame--${current.kind}`">
      <Transition name="stage-swap">
        <div :key="`${current.kind}-${selected}`" class="stage__slide">
          <BeforeAfter
            v-if="current.kind === 'compare'"
            ref="compare"
            fill
            :hover="false"
            :eager="selected === 0"
            :before="current.item.before"
            :after="current.item.after"
            :alt="current.item.alt"
            :framing="current.item.framing"
          />

          <div v-else-if="current.kind === 'cutout'" class="cut">
            <span
              v-for="b in BACKDROPS"
              :key="b.id"
              class="cut__bg"
              :class="[`cut__bg--${b.id}`, { 'is-on': backdrop === b.id }]"
              aria-hidden="true"
            ></span>
            <img
              class="cut__subject"
              :src="current.item.cutout"
              :alt="`${current.item.alt}, background removed`"
              :style="{ transform: framingTransform(current.item.framing) }"
              :loading="selected === 0 ? undefined : 'lazy'"
              :fetchpriority="selected === 0 ? 'high' : undefined"
              decoding="async"
            />
            <figure class="cut__original">
              <img
                :src="current.item.original"
                :alt="`${current.item.alt}, original photo`"
                loading="lazy"
                decoding="async"
              />
              <figcaption aria-hidden="true">Original</figcaption>
            </figure>
          </div>

          <div v-else class="prompt">
            <img
              class="prompt__img"
              :src="current.item.url"
              :alt="`Generated image: ${current.item.prompt}`"
              :loading="selected === 0 ? undefined : 'lazy'"
              :fetchpriority="selected === 0 ? 'high' : undefined"
              decoding="async"
            />
            <div class="prompt__card">
              <p class="prompt__label">Prompt</p>
              <p class="prompt__text">{{ current.item.prompt }}</p>
              <p class="prompt__meta">Aspect ratio {{ current.item.aspectRatio }}</p>
            </div>
          </div>
        </div>
      </Transition>
    </div>

    <div
      v-if="current.kind === 'cutout'"
      class="stage__toggle"
      role="radiogroup"
      aria-label="Backdrop"
    >
      <button
        v-for="b in BACKDROPS"
        :key="b.id"
        type="button"
        role="radio"
        class="chip"
        :aria-checked="backdrop === b.id"
        @click="backdrop = b.id"
      >
        <span class="chip__swatch" :class="`chip__swatch--${b.id}`" aria-hidden="true"></span>
        {{ b.label }}
      </button>
    </div>

    <div class="stage__strip" role="radiogroup" :aria-label="STAGE_KIND_LABEL[samples.kind]">
      <button
        v-for="(thumb, i) in thumbItems"
        :key="thumb.src"
        :ref="(el) => (thumbs[i] = el as HTMLButtonElement)"
        type="button"
        role="radio"
        class="thumb"
        :class="{ 'thumb--cut': samples.kind === 'cutout' }"
        :aria-checked="selected === i"
        :aria-label="thumb.alt"
        :tabindex="selected === i ? 0 : -1"
        @click="select(i)"
        @keydown="onThumbKey"
      >
        <img :src="thumb.src" alt="" loading="lazy" decoding="async" />
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '../checkerboard';

$ease: cubic-bezier(0.16, 1, 0.3, 1);
$stage-max-height: min(70svh, 40rem);

.stage {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  min-width: 0;
}

.stage__frame {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 3;
  max-height: $stage-max-height;
  border-radius: 1.25rem;
  overflow: hidden;
  background: rgb(var(--tw-surface-2));
  border: 1px solid rgb(var(--tw-hairline));
  box-shadow: 0 8px 40px rgb(var(--tw-scrim) / 0.3);
  isolation: isolate;
}

.stage__slide {
  position: absolute;
  inset: 0;
}

.stage-swap-enter-active,
.stage-swap-leave-active {
  transition: opacity 0.3s $ease;
}
.stage-swap-enter-from,
.stage-swap-leave-to {
  opacity: 0;
}

/* Cutout ----------------------------------------------------------- */
.cut {
  position: absolute;
  inset: 0;
}

.cut__bg {
  position: absolute;
  inset: 0;
  opacity: 0;
  transition: opacity 0.3s $ease;

  &.is-on {
    opacity: 1;
  }

  &--grid {
    @include checkerboard.checkerboard;
  }
  &--surface {
    background: rgb(var(--tw-surface-1));
  }
  &--copper {
    background: rgb(var(--tw-accent));
  }
}

.cut__subject {
  position: absolute;
  inset: 4% 8%;
  width: 84%;
  height: 92%;
  object-fit: contain;
  filter: drop-shadow(0 10px 18px rgb(var(--tw-scrim) / 0.28));
}

.cut__original {
  position: absolute;
  left: 1rem;
  bottom: 1rem;
  width: clamp(4.5rem, 16%, 6.5rem);
  margin: 0;
  border-radius: 0.625rem;
  overflow: hidden;
  border: 2px solid rgb(var(--tw-on-scrim) / 0.9);
  box-shadow: 0 6px 18px rgb(var(--tw-scrim) / 0.35);

  img {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 5;
    object-fit: cover;
  }

  figcaption {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    padding: 0.2rem 0;
    text-align: center;
    font-size: 0.625rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: rgb(var(--tw-on-scrim));
    background: rgb(var(--tw-scrim) / 0.62);
  }
}

/* Prompt ----------------------------------------------------------- */
.prompt {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);

  @media (min-width: 640px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}

.prompt__img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;

  @media (min-width: 640px) {
    position: static;
  }
}

.prompt__card {
  position: absolute;
  inset-inline: 0.75rem;
  bottom: 0.75rem;
  padding: 0.875rem 1rem;
  border-radius: 0.875rem;
  background: rgb(var(--tw-scrim) / 0.72);
  backdrop-filter: blur(8px);
  color: rgb(var(--tw-on-scrim));

  @media (min-width: 640px) {
    position: static;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.75rem;
    padding: clamp(1.25rem, 3vw, 2rem);
    border-radius: 0;
    background: rgb(var(--tw-surface-1));
    backdrop-filter: none;
    color: rgb(var(--tw-ink-primary));
  }
}

.prompt__label {
  margin: 0 0 0.25rem;
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgb(var(--tw-accent));
}

.prompt__text {
  margin: 0;
  font-family: 'Young Serif', Georgia, serif;
  font-size: clamp(0.9rem, 1.6vw, 1.15rem);
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;

  @media (min-width: 640px) {
    -webkit-line-clamp: 9;
    line-clamp: 9;
  }
}

.prompt__meta {
  margin: 0.5rem 0 0;
  font-size: 0.75rem;
  color: rgb(var(--tw-on-scrim-muted));

  @media (min-width: 640px) {
    color: rgb(var(--tw-ink-muted));
  }
}

/* Backdrop toggle + strip ------------------------------------------ */
.stage__toggle {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  padding: 0 1rem 0 0.75rem;
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  color: rgb(var(--tw-ink-secondary));
  background: rgb(var(--tw-surface-1));
  border: 1px solid rgb(var(--tw-hairline));
  border-radius: 9999px;
  cursor: pointer;
  transition:
    transform 0.18s $ease,
    opacity 0.18s $ease,
    box-shadow 0.18s $ease;

  &:hover {
    transform: translateY(-1px);
  }
  &:active {
    transform: scale(0.96);
  }
  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
  &[aria-checked='true'] {
    color: rgb(var(--tw-ink-primary));
    border-color: rgb(var(--tw-accent));
    box-shadow: 0 0 0 1px rgb(var(--tw-accent));
  }
}

.chip__swatch {
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  border: 1px solid rgb(var(--tw-hairline));

  &--grid {
    @include checkerboard.checkerboard;
    background-size: 8px 8px;
  }
  &--surface {
    background: rgb(var(--tw-surface-2));
  }
  &--copper {
    background: rgb(var(--tw-accent));
  }
}

.stage__strip {
  display: flex;
  gap: 0.625rem;
  overflow-x: auto;
  padding: 0.25rem;
  margin: -0.25rem;
  scrollbar-width: none;
}

.thumb {
  flex: 0 0 auto;
  width: clamp(4rem, 14vw, 5.25rem);
  aspect-ratio: 1;
  padding: 0;
  border-radius: 0.75rem;
  overflow: hidden;
  cursor: pointer;
  background: rgb(var(--tw-surface-2));
  border: 1px solid rgb(var(--tw-hairline));
  opacity: 0.72;
  transition:
    transform 0.18s $ease,
    opacity 0.18s $ease;

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &--cut img {
    object-fit: contain;
    @include checkerboard.checkerboard;
    background-size: 8px 8px;
  }

  &:hover {
    opacity: 1;
    transform: translateY(-2px);
  }
  &:active {
    transform: scale(0.95);
  }
  &:focus-visible {
    outline: 2px solid rgb(var(--tw-accent));
    outline-offset: 2px;
  }
  &[aria-checked='true'] {
    opacity: 1;
    border-color: rgb(var(--tw-accent));
    box-shadow: 0 0 0 2px rgb(var(--tw-accent));
  }
}

@media (prefers-reduced-motion: reduce) {
  .stage-swap-enter-active,
  .stage-swap-leave-active {
    transition-duration: 0.15s;
  }

  .cut__bg {
    transition-duration: 0.15s;
  }

  .chip,
  .thumb {
    transition: none;
  }

  .chip:hover,
  .chip:active,
  .thumb:hover,
  .thumb:active {
    transform: none;
  }
}
</style>
