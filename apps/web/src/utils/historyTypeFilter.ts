import { FeatureType, type FeatureFlagKey } from '@visual-ai/shared';

import { featureDisplayName } from '@/utils/featureLabels';

type FlagLookup = (key: FeatureFlagKey) => boolean;

export interface HistoryTypeOption {
  id: string;
  title: string;
  /** Features the option matches; omitted for a single image tool, whose id is the feature. */
  features?: readonly string[];
  /** The option shows while any of these surfaces is on; omitted when always available. */
  flags?: readonly FeatureFlagKey[];
}

export const HISTORY_TYPE_OPTIONS: readonly HistoryTypeOption[] = [
  { id: 'image', title: featureDisplayName('image') },
  { id: 'upscale', title: featureDisplayName('upscale') },
  { id: 'colorize', title: featureDisplayName('colorize') },
  { id: 'revive', title: featureDisplayName('revive') },
  { id: 'remove_bg', title: featureDisplayName('remove_bg') },
  { id: 'video', title: 'Video', features: [FeatureType.VIDEO], flags: ['video'] },
  { id: 'song', title: 'Song', features: [FeatureType.SONG], flags: ['song'] },
  { id: 'music', title: 'Music', features: [FeatureType.MUSIC], flags: ['music'] },
  { id: 'speech', title: 'Speech', features: [FeatureType.SPEECH], flags: ['speech'] },
  {
    id: 'tools',
    title: 'Tools',
    features: [FeatureType.WATERMARK_IMAGE, FeatureType.WATERMARK_VIDEO, FeatureType.AUTOCAPTION],
    flags: ['image-watermark', 'video-watermark', 'autocaption'],
  },
];

/** Options whose surfaces are on; the image tools always stay. */
export function visibleHistoryTypeOptions(isEnabled: FlagLookup): readonly HistoryTypeOption[] {
  return HISTORY_TYPE_OPTIONS.filter(
    (option) => option.flags === undefined || option.flags.some((flag) => isEnabled(flag)),
  );
}

/** No selection keeps everything; otherwise the feature must belong to a selected option. */
export function matchesTypeFilter(feature: string, selectedIds: readonly string[]): boolean {
  if (selectedIds.length === 0) return true;
  return selectedIds.some((id) => {
    const option = HISTORY_TYPE_OPTIONS.find((candidate) => candidate.id === id);
    return option?.features ? option.features.includes(feature) : id === feature;
  });
}
