import { FeatureType as SharedFeatureType } from '@visual-ai/shared';

import type { HistoryItem } from '@/stores/history';
import type { GroupedObject, IImageObject } from '@/types';

export enum FeatureType {
  IMAGE = 'image',
  UPSCALE = 'upscale',
  COLORIZE = 'colorize',
  REVIVE = 'revive',
  REMOVE_BG = 'remove_bg',
}

export const FeatureIconMap = {
  image: '$imageFrame',
  upscale: '$expand',
  colorize: '$dropper',
  revive: '$camera',
  remove_bg: '$layers',
};

/** Calendar-day key (YYYY-MM-DD) for stable grouping across locales. */
function getDateKey(item: IImageObject): string {
  if (!item.createdAt) return 'Unknown';
  const date = new Date(item.createdAt);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  // Local calendar day — avoids UTC midnight shifting the label.
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** e.g. "Sunday, 23 April 2023" */
function formatFullDate(dateKey: string): string {
  if (dateKey === 'Unknown') return dateKey;
  const date = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function groupByDate(data: IImageObject[]): GroupedObject[] {
  const grouped: { [key: string]: IImageObject[] } = {};

  data
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .forEach((item) => {
      const key = getDateKey(item);
      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(item);
    });

  return Object.keys(grouped).map((key) => ({
    title: formatFullDate(key),
    data: grouped[key],
    isDeleting: false,
  }));
}

export type HistoryChipId = 'all' | 'images' | 'videos' | 'music' | 'songs' | 'speech';

export interface HistoryChip {
  id: HistoryChipId;
  label: string;
}

/** Library type tabs (R42). Tool outputs file under Images or Videos by output type, so there is no Tools tab. */
export const HISTORY_CHIPS: readonly HistoryChip[] = [
  { id: 'all', label: 'All' },
  { id: 'images', label: 'Images' },
  { id: 'videos', label: 'Videos' },
  { id: 'music', label: 'Music' },
  { id: 'songs', label: 'Songs' },
  { id: 'speech', label: 'Speech' },
];

const CHIP_FEATURE: Partial<Record<HistoryChipId, SharedFeatureType>> = {
  music: SharedFeatureType.MUSIC,
  songs: SharedFeatureType.SONG,
  speech: SharedFeatureType.SPEECH,
};

/** Tabs that list audio or video, the only ones offering the "longest" sort. */
export const TIMED_CHIP_IDS: readonly HistoryChipId[] = ['videos', 'music', 'songs', 'speech'];

export function isHistoryChipId(value: unknown): value is HistoryChipId {
  return HISTORY_CHIPS.some((chip) => chip.id === value);
}

/** Does `entry` belong under tab `chip`? Media is filed by output type, images always under Images. */
export function matchesChip(chip: HistoryChipId, entry: HistoryItem): boolean {
  if (chip === 'all') return true;
  if (chip === 'images') return entry.kind === 'image' || entry.item.type === 'image';
  if (entry.kind === 'image') return false;
  if (chip === 'videos') return entry.item.type === 'video';
  return entry.item.feature === CHIP_FEATURE[chip];
}
