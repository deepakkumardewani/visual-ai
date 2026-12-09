import type { FeatureFlagKey } from '@visual-ai/shared';
import { describe, expect, it } from 'vitest';

import {
  APP_SURFACE,
  comingSoonNavGroups,
  navGroupsWithSoon,
  NAV_MENU_GROUPS,
  tabFromRouteName,
} from '@/utils/dashboardRoutes';

const ALL_OFF = () => false;
const ALL_ON = () => true;
const onlyOn =
  (...keys: FeatureFlagKey[]) =>
  (key: FeatureFlagKey) =>
    keys.includes(key);

const routeNames = (groups: { items: readonly { routeName: string }[] }[]) =>
  groups.flatMap((g) => g.items.map((i) => i.routeName));

describe('comingSoonNavGroups', () => {
  it('holds every flagged item in both groups when all flags are off', () => {
    const groups = comingSoonNavGroups(ALL_OFF);
    expect(groups.map((g) => g.id)).toEqual(['audio', 'tools']);
    expect(routeNames(groups)).toEqual([
      APP_SURFACE.AUDIO_SONG,
      APP_SURFACE.AUDIO_MUSIC,
      APP_SURFACE.AUDIO_SPEECH,
      APP_SURFACE.TOOLS_IMAGE_WATERMARK,
      APP_SURFACE.TOOLS_VIDEO_WATERMARK,
      APP_SURFACE.TOOLS_AUTOCAPTION,
      APP_SURFACE.TOOLS_SKETCH,
    ]);
  });

  it('is empty when every flag is on', () => {
    expect(comingSoonNavGroups(ALL_ON)).toEqual([]);
  });

  it('drops a group whose items are all enabled', () => {
    const groups = comingSoonNavGroups(onlyOn('song', 'music', 'speech'));
    expect(groups.map((g) => g.id)).toEqual(['tools']);
  });

  it('keeps only the off items inside a partially enabled group', () => {
    const groups = comingSoonNavGroups(onlyOn('song', 'sketch'));
    expect(routeNames(groups)).toEqual([
      APP_SURFACE.AUDIO_MUSIC,
      APP_SURFACE.AUDIO_SPEECH,
      APP_SURFACE.TOOLS_IMAGE_WATERMARK,
      APP_SURFACE.TOOLS_VIDEO_WATERMARK,
      APP_SURFACE.TOOLS_AUTOCAPTION,
    ]);
  });

  it('preserves group metadata and does not mutate the registry', () => {
    const before = NAV_MENU_GROUPS.map((g) => g.items.length);
    const [audio] = comingSoonNavGroups(ALL_OFF);
    expect(audio).toMatchObject({ id: 'audio', label: 'Audio', tab: 5 });
    expect(NAV_MENU_GROUPS.map((g) => g.items.length)).toEqual(before);
  });
});

describe('navGroupsWithSoon', () => {
  it('shows every item as soon when all flags are off', () => {
    const groups = navGroupsWithSoon(ALL_OFF);
    expect(groups.flatMap((g) => g.items).every((i) => i.soon === true)).toBe(true);
    expect(routeNames(groups)).toHaveLength(7);
  });

  it('shows no soon items when all flags are on', () => {
    const groups = navGroupsWithSoon(ALL_ON);
    expect(routeNames(groups)).toHaveLength(7);
    expect(groups.flatMap((g) => g.items).some((i) => i.soon)).toBe(false);
  });

  it('lists live items before soon items within a group', () => {
    const [audio] = navGroupsWithSoon(onlyOn('music'));
    expect(audio.items.map((i) => [i.routeName, i.soon])).toEqual([
      [APP_SURFACE.AUDIO_MUSIC, undefined],
      [APP_SURFACE.AUDIO_SONG, true],
      [APP_SURFACE.AUDIO_SPEECH, true],
    ]);
  });
});

describe('tabFromRouteName for the coming-soon page', () => {
  it('maps a flag param to the tab of the surface it gates', () => {
    expect(tabFromRouteName(APP_SURFACE.COMING_SOON, { flag: 'song' })).toBe(5);
    expect(tabFromRouteName(APP_SURFACE.COMING_SOON, { flag: 'sketch' })).toBe(6);
    expect(tabFromRouteName(APP_SURFACE.COMING_SOON, { flag: 'video' })).toBe(4);
  });

  it('returns null for an unknown or missing flag', () => {
    expect(tabFromRouteName(APP_SURFACE.COMING_SOON, { flag: 'nope' })).toBeNull();
    expect(tabFromRouteName(APP_SURFACE.COMING_SOON)).toBeNull();
  });
});
