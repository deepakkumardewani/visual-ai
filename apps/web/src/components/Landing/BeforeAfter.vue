<script setup lang="ts">
import { ImgComparisonSlider } from '@img-comparison-slider/vue';
import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { framingTransform, type CutoutFraming } from '@/utils/featureSamples';

const props = withDefaults(
  defineProps<{
    before: string;
    after: string;
    beforeLabel?: string;
    afterLabel?: string;
    /** Fill parent box and crop with object-fit: cover (for equal card frames). */
    fill?: boolean;
    /** Pass 'eager' when the pair is the first visible image on the page. */
    loading?: 'lazy' | 'eager';
    /** The first stage image: no lazy loading and a high fetch priority (the page's LCP). */
    eager?: boolean;
    /** Specific description of the pair; falls back to a generic one. */
    alt?: string;
    /** Slide with the pointer on hover (Home); the product stage uses drag only. */
    hover?: boolean;
    /** Zooms both halves onto a detail so a low-res input reads as soft at stage size. */
    framing?: CutoutFraming;
  }>(),
  { loading: 'lazy', eager: false, hover: true, alt: undefined, framing: undefined },
);

/** The library's own default; passing `value` as a prop would make Vue reset it on every re-render. */
const SLIDER_START = 50;
const SLIDER_LABEL = 'Drag to compare before and after';

const firstLoaded = ref(false);
const secondLoaded = ref(false);
const firstImg = ref<HTMLImageElement | null>(null);
const secondImg = ref<HTMLImageElement | null>(null);
const sliderRef = ref<InstanceType<typeof ImgComparisonSlider> | null>(null);
const position = ref(SLIDER_START);

const imgLoading = computed(() => (props.eager ? undefined : props.loading));
const imgPriority = computed(() => (props.eager ? 'high' : undefined));
const framingStyle = computed(() =>
  props.framing ? { transform: framingTransform(props.framing) } : undefined,
);
const beforeAlt = computed(() =>
  props.alt ? `${props.alt}, before` : 'Original image, before processing',
);
const afterAlt = computed(() =>
  props.alt ? `${props.alt}, after` : 'Result, after processing with Visual AI',
);

function sliderHost(): (HTMLElement & { value?: number }) | undefined {
  return sliderRef.value?.$el as (HTMLElement & { value?: number }) | undefined;
}

/** Moves the handle; used by the one-time hint and to reset on sample change. */
function setValue(next: number) {
  const host = sliderHost();
  if (host) host.value = next;
  position.value = next;
}

function onSlide(event: Event) {
  const detail = (event as CustomEvent<number>).detail;
  const host = sliderHost();
  position.value = Math.round(typeof detail === 'number' ? detail : (host?.value ?? SLIDER_START));
}

defineExpose({ setValue, position });

const FILL_SHADOW_CSS = `
  :host {
    display: block !important;
    width: 100% !important;
    height: 100% !important;
    position: absolute !important;
    inset: 0 !important;
  }
  .first,
  .second,
  .first-overlay,
  .first-overlay-container {
    position: absolute !important;
    inset: 0 !important;
    width: 100% !important;
    height: 100% !important;
    max-height: none !important;
  }
  .second {
    overflow: hidden !important;
  }
  ::slotted(img) {
    display: block !important;
    width: 100% !important;
    height: 100% !important;
    max-width: none !important;
    object-fit: cover !important;
    object-position: center !important;
  }
`;

function applyFillStyles() {
  if (!props.fill) return;
  const host = sliderRef.value?.$el as HTMLElement | undefined;
  const shadow = host?.shadowRoot;
  if (!shadow) return;

  let styleEl = shadow.getElementById('ba-fill-styles') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'ba-fill-styles';
    shadow.appendChild(styleEl);
  }
  styleEl.textContent = FILL_SHADOW_CSS;
}

onMounted(async () => {
  if (firstImg.value?.complete) firstLoaded.value = true;
  if (secondImg.value?.complete) secondLoaded.value = true;
  await nextTick();
  applyFillStyles();
  // Component may upgrade shadow after first paint
  requestAnimationFrame(applyFillStyles);
});

watch(
  () => props.fill,
  async () => {
    await nextTick();
    applyFillStyles();
  },
);
</script>

<template>
  <figure class="ba" :class="{ 'ba--fill': fill }">
    <ImgComparisonSlider
      ref="sliderRef"
      class="ba__slider"
      :hover="hover ? 'hover' : undefined"
      role="slider"
      :aria-label="SLIDER_LABEL"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="position"
      @slide="onSlide"
    >
      <img
        ref="firstImg"
        slot="first"
        class="ba__img"
        :style="framingStyle"
        :src="before"
        :alt="beforeAlt"
        :loading="imgLoading"
        :fetchpriority="imgPriority"
        decoding="async"
        @load="firstLoaded = true"
        @error="firstLoaded = true"
      />
      <img
        ref="secondImg"
        slot="second"
        class="ba__img"
        :style="framingStyle"
        :src="after"
        :alt="afterAlt"
        :loading="imgLoading"
        :fetchpriority="imgPriority"
        decoding="async"
        @load="secondLoaded = true"
        @error="secondLoaded = true"
      />
      <span slot="handle" class="ba__grip" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />
        </svg>
      </span>
    </ImgComparisonSlider>

    <transition name="ba-fade">
      <div v-if="!(firstLoaded && secondLoaded)" class="ba__skeleton"></div>
    </transition>

    <figcaption class="ba__caption">
      <span class="ba__tag ba__tag--before" aria-hidden="true">{{ beforeLabel ?? 'Before' }}</span>
      <span class="ba__tag ba__tag--after" aria-hidden="true">{{ afterLabel ?? 'After' }}</span>
    </figcaption>
  </figure>
</template>

<style scoped lang="scss">
.ba {
  position: relative;
  margin: 0;
  border-radius: 20px;
  overflow: hidden;
  background: rgb(var(--tw-surface-2));
  box-shadow: 0 8px 40px rgb(9 7 5 / 0.3);
  border: 1px solid rgb(var(--tw-hairline));
}

.ba--fill {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  border: none;
  box-shadow: none;
}

.ba__slider {
  --divider-width: 2px;
  --divider-color: rgb(var(--tw-accent));
  display: block;
  width: 100%;
  touch-action: pan-y;

  /* The native outline is painted under the slotted images; the ring is drawn by .ba::after. */
  &:focus-visible {
    outline: none;
  }
}

/* Inset ring above the images and inside the clipping frame, so it is never cut off. */
.ba:has(.ba__slider:focus-visible)::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 3;
  border-radius: inherit;
  box-shadow: inset 0 0 0 3px rgb(var(--tw-accent));
  pointer-events: none;
}

/* 44px hit area for the draggable handle (WCAG target size). */
.ba__grip {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 9999px;
  color: rgb(var(--tw-canvas));
  background: rgb(var(--tw-accent));
  box-shadow: 0 2px 12px rgb(9 7 5 / 0.45);
  transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

.ba__slider:hover .ba__grip {
  transform: scale(1.08);
}

.ba__slider:active .ba__grip {
  transform: scale(0.94);
}

.ba--fill .ba__slider {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.ba__img {
  display: block;
  width: 100%;
  height: auto;
  object-fit: cover;
}

.ba--fill .ba__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}

.ba__skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    110deg,
    rgb(var(--tw-surface-2)) 30%,
    rgb(var(--tw-surface-3)) 50%,
    rgb(var(--tw-surface-2)) 70%
  );
  background-size: 200% 100%;
  animation: ba-shimmer 1.4s ease-in-out infinite;
}

.ba__caption {
  display: contents;
}

.ba__tag {
  position: absolute;
  top: 1rem;
  z-index: 2;
  padding: 0.3rem 0.7rem;
  font-family: 'Source Sans 3', system-ui, sans-serif;
  font-size: 0.7rem;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  /* Chip sits on photos in both themes, so its ink is fixed light over the fixed dark scrim. */
  color: rgb(247 241 232);
  background: rgba(24, 18, 14, 0.66);
  backdrop-filter: blur(6px);
  border: 1px solid rgba(240, 232, 220, 0.14);
  border-radius: 9999px;
  pointer-events: none;

  &--before {
    left: 1rem;
  }
  &--after {
    right: 1rem;
    color: rgb(9 7 5);
    background: rgb(var(--tw-accent) / 0.92);
    border-color: transparent;
  }
}

.ba-fade-leave-active {
  transition: opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}
.ba-fade-leave-to {
  opacity: 0;
}

@keyframes ba-shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ba__skeleton {
    animation: none;
  }

  .ba__grip,
  .ba__slider:hover .ba__grip,
  .ba__slider:active .ba__grip {
    transition: none;
    transform: none;
  }
}
</style>
