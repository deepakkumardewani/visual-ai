/** Studio motion durations in ms; mirror --tw-duration-* in style.scss. */
export const MOTION_DURATION_MS = { fast: 160, base: 260, slow: 380 } as const;

/** Easing curve; mirrors --tw-ease-out-expo in style.scss. */
export const MOTION_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

/**
 * Arrival stagger between sibling items. `min` is the single-step delay used by StudioFrame; `max` is
 * the per-item step for lists. The total cap wins over `min` when a list is long.
 */
export const MOTION_STAGGER_MS = { min: 40, max: 80 } as const;
export const MOTION_STAGGER_TOTAL_MAX_MS = 400;

/** Opacity-only fade used instead of transforms when reduced motion is on. */
export const MOTION_REDUCED_FADE_MS = 150;

/** Studio composer width; mirrors --tw-composer-width in style.scss (R92). */
export const STUDIO_COMPOSER_WIDTH_PX = 520;
