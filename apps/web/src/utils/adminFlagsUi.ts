import { FEATURE_FLAG_GROUPS } from '@visual-ai/shared';
import type { AdminFlagDto, FeatureFlagGroup } from '@visual-ai/shared';

const SECOND_MS = 1000;
const RELATIVE_UNITS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
];
/** Under a minute reads as "just now" rather than a ticking seconds count. */
const JUST_NOW = 'just now';

const RELATIVE_FORMAT = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const ABSOLUTE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function parseIso(iso: string | null): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatRelativeTime(iso: string | null, now: number = Date.now()): string {
  const date = parseIso(iso);
  if (!date) return '';
  const elapsedSeconds = Math.round((date.getTime() - now) / SECOND_MS);
  for (const [unit, seconds] of RELATIVE_UNITS) {
    if (Math.abs(elapsedSeconds) >= seconds) {
      return RELATIVE_FORMAT.format(Math.round(elapsedSeconds / seconds), unit);
    }
  }
  return JUST_NOW;
}

export function formatAbsoluteTime(iso: string | null): string {
  const date = parseIso(iso);
  return date ? ABSOLUTE_FORMAT.format(date) : '';
}

export const STALE_FLAG_HINT =
  'No longer in the registry, so it cannot be toggled. Safe to delete from the database.';

const FLAG_GROUP_TITLES: Readonly<Record<FeatureFlagGroup, string>> = {
  studio: 'Studios',
  tool: 'Tools',
};
const STALE_SECTION = { id: 'stale', title: 'Stale' } as const;

export interface FlagSection {
  id: FeatureFlagGroup | typeof STALE_SECTION.id;
  title: string;
  flags: AdminFlagDto[];
}

/** Registry groups in FEATURE_FLAG_GROUPS order, then DB-only stale rows; empty sections are dropped. */
export function groupFlagsForDisplay(flags: readonly AdminFlagDto[]): FlagSection[] {
  const registrySections: FlagSection[] = FEATURE_FLAG_GROUPS.map((group) => ({
    id: group,
    title: FLAG_GROUP_TITLES[group],
    flags: flags.filter((flag) => !flag.stale && flag.group === group),
  }));
  const staleSection: FlagSection = {
    ...STALE_SECTION,
    flags: flags.filter((flag) => flag.stale),
  };
  return [...registrySections, staleSection].filter((section) => section.flags.length > 0);
}
