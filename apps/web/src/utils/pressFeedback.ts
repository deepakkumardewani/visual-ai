/**
 * Pressed state for header controls, menu rows and dialog buttons. One combined transition list, because a second
 * `tw-transition-*` utility on the same element would silently replace the first.
 * Under reduced motion nothing scales; the press dims instead.
 */
const PRESS_BASE =
  'tw-transition-[color,background-color,border-color,opacity,transform] tw-duration-fast tw-ease-out disabled:active:tw-scale-100 motion-reduce:tw-transition-none motion-reduce:active:tw-scale-100 motion-reduce:active:tw-opacity-80';

/** Pills, icon buttons and tabs. */
export const PRESS_CONTROL = `${PRESS_BASE} active:tw-scale-[0.97]`;

/** Full-width rows: the same 3% would move their edges too far. */
export const PRESS_ROW = `${PRESS_BASE} active:tw-scale-[0.985]`;
