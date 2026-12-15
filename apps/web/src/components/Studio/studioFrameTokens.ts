/** Studio frame identifiers shared by the frame, its hosts and specs (kept out of the SFC so specs can import them). */
export type StudioAccent = 'video' | 'song' | 'music' | 'speech' | 'tools';

export const STUDIO_TAB = { create: 'create', library: 'library' } as const;
export type StudioTab = (typeof STUDIO_TAB)[keyof typeof STUDIO_TAB];

/** Marks the hero composer the docked column flies in from (M18). */
export const DOCK_SOURCE_ATTR = 'data-studio-dock-source';
/** Optional mark on the docked composer inside the composer column; defaults to the column. */
export const DOCK_TARGET_ATTR = 'data-studio-dock-target';
