/**
 * Black ink on a white bitmap, shown as ink on the page: white drops out against the paper, and in
 * dark mode the ink is turned light. Only the picture on screen changes, never the file.
 */
export const SKETCH_BLEND_CLASS = 'tw-mix-blend-multiply dark:tw-mix-blend-screen dark:tw-invert';
/** An uploaded photo keeps its own colours; only its white paper drops out in light mode. */
export const UPLOAD_BLEND_CLASS = 'tw-mix-blend-multiply dark:tw-mix-blend-normal';
/**
 * The dotted sheet. Every layer that fades or scales carries its own, because an animated layer is
 * isolated: its ink would blend with nothing and flash as a white square.
 */
export const SKETCH_PAPER_CLASS =
  'tw-bg-canvas tw-bg-[radial-gradient(circle,rgb(var(--tw-ink-faint)/0.45)_0.0625rem,transparent_0.09375rem)] tw-bg-[length:1.625rem_1.625rem]';
