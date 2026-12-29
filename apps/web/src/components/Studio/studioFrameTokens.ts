/** Studio frame identifiers shared by the frame, its hosts and specs (kept out of the SFC so specs can import them). */
export type StudioAccent = 'video' | 'song' | 'music' | 'speech' | 'tools';

export const STUDIO_TAB = { create: 'create', library: 'library' } as const;
export type StudioTab = (typeof STUDIO_TAB)[keyof typeof STUDIO_TAB];

/** Marks the hero composer the docked column flies in from (M18). */
export const DOCK_SOURCE_ATTR = 'data-studio-dock-source';
/** Optional mark on the docked composer inside the composer column; defaults to the column. */
export const DOCK_TARGET_ATTR = 'data-studio-dock-target';
/**
 * Where keyboard focus goes when the frame rebuilds its content under the focused control. The
 * element needs `tabindex="-1"`; a studio that marks nothing gets no focus handling.
 */
export const FOCUS_TARGET_ATTR = 'data-studio-focus-target';

/** Inside the target: the one control to focus instead of it, e.g. the file button when empty. */
export const FOCUS_PREFERRED_ATTR = 'data-studio-focus-preferred';

/**
 * Pins a docked composer's action row to the foot of its pane, so Generate stays in reach however
 * long the text gets. The negative offsets cancel the pane's own padding, so nothing scrolls past
 * under the row. Below 1024px MobileGenerateBar takes over.
 */
export const DOCKED_ACTION_ROW_CLASS =
  'max-lg:tw-hidden lg:tw-sticky lg:-tw-bottom-10 lg:tw-z-10 lg:-tw-mx-7 lg:-tw-mb-10 lg:tw-border-0 lg:tw-border-t lg:tw-border-solid lg:tw-border-hairline lg:tw-bg-canvas lg:tw-px-7 lg:tw-py-3.5';

/** Marks a notice about an unsaved result; the arrival scrolls to it. */
export const UNSAVED_NOTICE_ATTR = 'data-unsaved-notice';
