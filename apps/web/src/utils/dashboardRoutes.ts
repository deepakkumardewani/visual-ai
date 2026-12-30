import type { FeatureFlagKey } from '@visual-ai/shared';
import type { LocationQuery, RouteLocationNormalizedLoaded } from 'vue-router';

import { FeatureType } from '@/types';

import { comingSoonEntries } from '@/utils/comingSoon';
import { FEATURES } from '@/utils/constants';

/** Vue Router names for the main app shell surfaces. */
export const APP_SURFACE = {
  CREATE: 'create',
  EXPLORE: 'explore',
  LIBRARY: 'library',
  VIDEO: 'video',
  AUDIO_SONG: 'audio-song',
  AUDIO_MUSIC: 'audio-music',
  AUDIO_SPEECH: 'audio-speech',
  TOOLS_IMAGE_WATERMARK: 'tools-image-watermark',
  TOOLS_VIDEO_WATERMARK: 'tools-video-watermark',
  TOOLS_AUTOCAPTION: 'tools-autocaption',
  TOOLS_SKETCH: 'tools-sketch',
  /** Destination of a flagged-off surface; lives in the app shell so the header stays. */
  COMING_SOON: 'coming-soon',
} as const;

export type AppSurfaceName = (typeof APP_SURFACE)[keyof typeof APP_SURFACE];

/** Path of the Library surface, for links that don't go through the route name. */
export const LIBRARY_PATH = '/library';

/** Surfaces behind a feature flag; every other surface is always on. */
export const SURFACE_FLAG: Partial<Record<AppSurfaceName, FeatureFlagKey>> = {
  [APP_SURFACE.VIDEO]: 'video',
  [APP_SURFACE.AUDIO_SONG]: 'song',
  [APP_SURFACE.AUDIO_MUSIC]: 'music',
  [APP_SURFACE.AUDIO_SPEECH]: 'speech',
  [APP_SURFACE.TOOLS_IMAGE_WATERMARK]: 'image-watermark',
  [APP_SURFACE.TOOLS_VIDEO_WATERMARK]: 'video-watermark',
  [APP_SURFACE.TOOLS_AUTOCAPTION]: 'autocaption',
  [APP_SURFACE.TOOLS_SKETCH]: 'sketch',
};

/** Pinia `appStore.tab` values historically used by the dashboard. */
export const APP_SURFACE_TAB = {
  [APP_SURFACE.CREATE]: 1,
  [APP_SURFACE.EXPLORE]: 2,
  [APP_SURFACE.LIBRARY]: 3,
  [APP_SURFACE.VIDEO]: 4,
  audio: 5,
  tools: 6,
} as const;

/** Header menu entry: one studio route shown in a dropdown or the mobile accordion. */
export interface NavMenuItem {
  routeName: AppSurfaceName;
  path: string;
  label: string;
  description: string;
  /** 24x24 stroke-icon path data, drawn at 16 px. */
  iconPath: string;
  /** Flag is off: the item still shows, dimmed, and opens the coming-soon page. */
  soon?: boolean;
}

export interface NavMenuGroupDef {
  id: 'audio' | 'tools';
  label: string;
  tab: number;
  items: readonly NavMenuItem[];
}

export const AUDIO_MENU_ITEMS: readonly NavMenuItem[] = [
  {
    routeName: APP_SURFACE.AUDIO_SONG,
    path: '/audio/song',
    label: 'Song',
    description: 'Full songs with vocals from lyrics',
    iconPath: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  },
  {
    routeName: APP_SURFACE.AUDIO_MUSIC,
    path: '/audio/music',
    label: 'Music',
    description: 'Instrumentals and soundscapes from a prompt',
    iconPath: 'M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4',
  },
  {
    routeName: APP_SURFACE.AUDIO_SPEECH,
    path: '/audio/speech',
    label: 'Speech',
    description: 'Natural voiceover from your text',
    iconPath: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM19 11a7 7 0 0 1-14 0M12 18v3',
  },
];

export const TOOLS_MENU_ITEMS: readonly NavMenuItem[] = [
  {
    routeName: APP_SURFACE.TOOLS_IMAGE_WATERMARK,
    path: '/tools/image-watermark',
    label: 'Image watermark',
    description: 'Stamp a logo or text on photos',
    iconPath: 'M4 5h16v14H4zM8 15l3-3 2 2 3-4 4 5',
  },
  {
    routeName: APP_SURFACE.TOOLS_VIDEO_WATERMARK,
    path: '/tools/video-watermark',
    label: 'Video watermark',
    description: 'Add a logo to a video clip',
    iconPath: 'M3 6h13v12H3zM16 10l5-3v10l-5-3',
  },
  {
    routeName: APP_SURFACE.TOOLS_AUTOCAPTION,
    path: '/tools/autocaption',
    label: 'Autocaption',
    description: 'Burn captions into a video automatically',
    iconPath: 'M3 5h18v14H3zM7 11h4M7 15h2M13 11h4M11 15h6',
  },
  {
    routeName: APP_SURFACE.TOOLS_SKETCH,
    path: '/tools/sketch',
    label: 'Sketch to image',
    description: 'Draw a rough idea and turn it into art',
    iconPath: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  },
];

export const NAV_MENU_GROUPS: readonly NavMenuGroupDef[] = [
  { id: 'audio', label: 'Audio', tab: APP_SURFACE_TAB.audio, items: AUDIO_MENU_ITEMS },
  { id: 'tools', label: 'Tools', tab: APP_SURFACE_TAB.tools, items: TOOLS_MENU_ITEMS },
];

/** True when the surface has no flag or its flag is on. */
export function isSurfaceEnabled(
  routeName: AppSurfaceName,
  isEnabled: (key: FeatureFlagKey) => boolean,
): boolean {
  const flag = SURFACE_FLAG[routeName];
  return flag === undefined || isEnabled(flag);
}

/** Nav groups with disabled items removed; a group whose items are all off disappears. */
export function visibleNavGroups(isEnabled: (key: FeatureFlagKey) => boolean): NavMenuGroupDef[] {
  return NAV_MENU_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => isSurfaceEnabled(item.routeName, isEnabled)),
  })).filter((group) => group.items.length > 0);
}

/** Nav groups holding only the items whose flag is OFF and that have coming-soon copy, so nav can render them as Soon. */
export function comingSoonNavGroups(
  isEnabled: (key: FeatureFlagKey) => boolean,
): NavMenuGroupDef[] {
  const soonKeys = new Set(comingSoonEntries(isEnabled).map((entry) => entry.flagKey));
  return NAV_MENU_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      const flag = SURFACE_FLAG[item.routeName];
      return flag !== undefined && soonKeys.has(flag);
    }),
  })).filter((group) => group.items.length > 0);
}

/** Nav groups for the header: live items first, then Soon items; a group stays while it has either. */
export function navGroupsWithSoon(isEnabled: (key: FeatureFlagKey) => boolean): NavMenuGroupDef[] {
  const live = visibleNavGroups(isEnabled);
  const soon = comingSoonNavGroups(isEnabled);
  return NAV_MENU_GROUPS.map((group) => {
    const liveItems = live.find((g) => g.id === group.id)?.items ?? [];
    const soonItems = (soon.find((g) => g.id === group.id)?.items ?? []).map((item) => ({
      ...item,
      soon: true,
    }));
    return { ...group, items: [...liveItems, ...soonItems] };
  }).filter((group) => group.items.length > 0);
}

const APP_SURFACE_NAMES: ReadonlySet<unknown> = new Set(Object.values(APP_SURFACE));

const ROUTE_TAB_BY_NAME: ReadonlyMap<unknown, number> = new Map<unknown, number>([
  [APP_SURFACE.CREATE, APP_SURFACE_TAB.create],
  [APP_SURFACE.EXPLORE, APP_SURFACE_TAB.explore],
  [APP_SURFACE.LIBRARY, APP_SURFACE_TAB.library],
  [APP_SURFACE.VIDEO, APP_SURFACE_TAB.video],
  ...NAV_MENU_GROUPS.flatMap((group): [unknown, number][] =>
    group.items.map((item) => [item.routeName, group.tab]),
  ),
]);

const FEATURE_IDS = new Set(FEATURES.map((feature) => feature.id));

export function isValidFeatureParam(value: unknown): value is FeatureType {
  return typeof value === 'string' && FEATURE_IDS.has(value as FeatureType);
}

export function resolveCreateFeature(param: unknown): FeatureType {
  return isValidFeatureParam(param) ? param : FeatureType.IMAGE;
}

export function isAppShellRoute(
  route: Pick<RouteLocationNormalizedLoaded, 'name'> | { name?: string | symbol | null },
): boolean {
  return APP_SURFACE_NAMES.has(route.name);
}

/** Nav tab for a route; a coming-soon page belongs to the tab of the surface its flag gates. */
export function tabFromRouteName(name: unknown, params?: Record<string, unknown>): number | null {
  if (name === APP_SURFACE.COMING_SOON) {
    const surface = (Object.keys(SURFACE_FLAG) as AppSurfaceName[]).find(
      (key) => SURFACE_FLAG[key] === params?.flag,
    );
    return surface ? (ROUTE_TAB_BY_NAME.get(surface) ?? null) : null;
  }
  return ROUTE_TAB_BY_NAME.get(name) ?? null;
}

/** Build a create-surface location. Omits `:feature` when defaulting to image. */
export function createFeatureLocation(
  feature: FeatureType | string = FeatureType.IMAGE,
  query: LocationQuery = {},
) {
  const resolved = resolveCreateFeature(feature);
  return {
    name: APP_SURFACE.CREATE,
    params: resolved === FeatureType.IMAGE ? {} : { feature: resolved },
    query,
  } as const;
}

/**
 * Redirect `/dashboard?feature=` / `?tool=` → `/create/:feature`, preserving
 * remaining query params (e.g. `model`).
 */
export function dashboardRedirectLocation(to: { query: LocationQuery; hash?: string }) {
  const tool = typeof to.query.tool === 'string' ? to.query.tool : undefined;
  const feature = typeof to.query.feature === 'string' ? to.query.feature : undefined;
  const featureId = tool ?? feature;

  const nextQuery: LocationQuery = { ...to.query };
  delete nextQuery.feature;
  delete nextQuery.tool;

  if (isValidFeatureParam(featureId) && featureId !== FeatureType.IMAGE) {
    return {
      path: `/create/${featureId}`,
      query: nextQuery,
      hash: to.hash,
    };
  }

  return {
    path: '/create',
    query: nextQuery,
    hash: to.hash,
  };
}

/** Redirect the retired `/assets` URL to the Library, keeping the query and hash. */
export function libraryRedirectLocation(to: { query: LocationQuery; hash?: string }) {
  return { path: LIBRARY_PATH, query: to.query, hash: to.hash };
}
