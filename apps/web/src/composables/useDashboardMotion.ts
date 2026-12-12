import { computed, type ComputedRef } from 'vue';

import { useReducedMotion } from '@/composables/useReducedMotion';

export interface DashboardMotionClasses {
  reducedMotion: ComputedRef<boolean>;
  interactiveTransition: ComputedRef<string>;
  pressable: ComputedRef<string>;
  chevronTransition: ComputedRef<string>;
  imageHoverZoom: ComputedRef<string>;
  cardHover: ComputedRef<string>;
  imageCard: ComputedRef<string>;
  imageCardZoom: ComputedRef<string>;
  imageCardOverlay: ComputedRef<string>;
  imageCardActions: ComputedRef<string>;
}

/**
 * Shared image-card hover spec (generator tiles, Assets tiles, Explore cards): image zoom 1.03 over
 * 300ms ease-out, overlay fade 220ms, a 4px rise plus 35ms stagger on the action cluster, and a 0.985
 * press. Keyboard focus reveals the overlay instantly; touch shows it permanently.
 * Cards using these classes must be `tw-group`.
 */
const REVEAL_ON = 'group-hover:tw-opacity-100 group-focus-within:tw-opacity-100';
const REVEAL_ON_TOUCH =
  '[@media(hover:none)]:tw-opacity-100 [@media(pointer:coarse)]:tw-opacity-100';
const SETTLE_ON = 'group-hover:tw-translate-y-0 group-focus-within:tw-translate-y-0';
const SETTLE_ON_TOUCH =
  '[@media(hover:none)]:tw-translate-y-0 [@media(pointer:coarse)]:tw-translate-y-0';
const INSTANT_ON_FOCUS = 'group-focus-within:tw-duration-0';
const STAGGER_ON_HOVER =
  'group-hover:[&>*:nth-child(2)]:tw-delay-[35ms] group-hover:[&>*:nth-child(3)]:tw-delay-[70ms] group-hover:[&>*:nth-child(4)]:tw-delay-[105ms]';

const IMAGE_CARD_STATIC = 'hover:tw-ring-accent/40 hover:tw-shadow-elevated';
const IMAGE_CARD_MOTION =
  'tw-transition-[transform,box-shadow] tw-duration-base tw-ease-out active:tw-scale-[0.985] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100';
const IMAGE_ZOOM = 'group-hover:tw-scale-[1.03] motion-reduce:group-hover:tw-scale-100';
const OVERLAY_BASE = `tw-opacity-0 ${REVEAL_ON} ${REVEAL_ON_TOUCH}`;
const OVERLAY_MOTION = `tw-transition-opacity tw-duration-[220ms] tw-ease-out ${INSTANT_ON_FOCUS} motion-reduce:tw-transition-none`;
const ACTIONS_BASE = `[&>*]:tw-opacity-0 group-hover:[&>*]:tw-opacity-100 group-focus-within:[&>*]:tw-opacity-100 [@media(hover:none)]:[&>*]:tw-opacity-100 [@media(pointer:coarse)]:[&>*]:tw-opacity-100`;
const ACTIONS_MOTION = `tw-translate-y-1 ${SETTLE_ON} ${SETTLE_ON_TOUCH} motion-reduce:tw-translate-y-0 tw-transition-transform tw-duration-[220ms] tw-ease-out ${INSTANT_ON_FOCUS} [&>*]:tw-transition-[opacity,transform,color,background-color,filter] [&>*]:tw-duration-[220ms] [&>*]:tw-ease-out group-focus-within:[&>*]:tw-duration-0 ${STAGGER_ON_HOVER} motion-reduce:tw-transition-none motion-reduce:[&>*]:tw-transition-none`;

/**
 * Token-aligned interaction classes for the dashboard, gated by reduced-motion preference.
 */
export function useDashboardMotion(): DashboardMotionClasses {
  const reducedMotion = useReducedMotion();

  const interactiveTransition = computed(
    () => 'tw-transition-colors tw-duration-fast motion-reduce:tw-transition-none',
  );

  const pressable = computed(() =>
    reducedMotion.value
      ? 'active:tw-opacity-90'
      : 'tw-transition-transform tw-duration-fast tw-ease-soft active:tw-scale-[0.98] motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100',
  );

  const chevronTransition = computed(() =>
    reducedMotion.value
      ? ''
      : 'tw-transition-transform tw-duration-base tw-ease-soft motion-reduce:tw-transition-none',
  );

  const imageHoverZoom = computed(() =>
    reducedMotion.value
      ? ''
      : 'tw-transition-transform tw-duration-fast group-hover:tw-scale-[1.02] motion-reduce:tw-transition-none motion-reduce:group-hover:tw-scale-100',
  );

  const cardHover = computed(() =>
    reducedMotion.value
      ? ''
      : 'tw-transition-[border-color,box-shadow] tw-duration-fast hover:tw-border-accent/30 hover:tw-shadow-elevated motion-reduce:tw-transition-none',
  );

  const imageCard = computed(() =>
    reducedMotion.value ? IMAGE_CARD_STATIC : `${IMAGE_CARD_STATIC} ${IMAGE_CARD_MOTION}`,
  );

  const imageCardZoom = computed(() => (reducedMotion.value ? '' : IMAGE_ZOOM));

  const imageCardOverlay = computed(() =>
    reducedMotion.value ? OVERLAY_BASE : `${OVERLAY_BASE} ${OVERLAY_MOTION}`,
  );

  const imageCardActions = computed(() =>
    reducedMotion.value ? ACTIONS_BASE : `${ACTIONS_BASE} ${ACTIONS_MOTION}`,
  );

  return {
    reducedMotion,
    interactiveTransition,
    pressable,
    chevronTransition,
    imageHoverZoom,
    cardHover,
    imageCard,
    imageCardZoom,
    imageCardOverlay,
    imageCardActions,
  };
}
