/** Style tags come from the prompt's short comma phrases; longer clauses stay in the quote. */
export const TAG_MAX_WORDS = 3;
export const TAG_MAX_COUNT = 4;
export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const SECTION_LABEL = /^\s*\[(.+?)\]\s*$/;

export interface LyricSection {
  label: string;
  lines: string[];
}

export function styleTagsOf(prompt: string | undefined): string[] {
  if (!prompt) return [];
  return prompt
    .split(/[,·]/)
    .map((part) => part.trim())
    .filter((part) => part && part.split(/\s+/).length <= TAG_MAX_WORDS)
    .slice(0, TAG_MAX_COUNT);
}

/** `[Verse 1]` style markers start a section; text before any marker is an unlabelled section. */
export function lyricSectionsOf(lyrics: string | undefined): LyricSection[] {
  if (!lyrics?.trim()) return [];
  const sections: LyricSection[] = [];
  for (const raw of lyrics.split('\n')) {
    const label = SECTION_LABEL.exec(raw)?.[1];
    if (label) {
      sections.push({ label, lines: [] });
      continue;
    }
    const line = raw.trim();
    if (!line) continue;
    if (!sections.length) sections.push({ label: '', lines: [] });
    sections[sections.length - 1].lines.push(line);
  }
  return sections.filter((section) => section.lines.length > 0);
}

/** "made 4 hours ago", "made yesterday", else the date. */
export function madeAgo(createdAt: string | undefined, now = Date.now()): string {
  if (!createdAt) return '';
  const elapsed = now - new Date(createdAt).getTime();
  if (elapsed < HOUR_MS) return 'made just now';
  if (elapsed < DAY_MS) {
    const hours = Math.floor(elapsed / HOUR_MS);
    return `made ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  }
  if (elapsed < 2 * DAY_MS) return 'made yesterday';
  return `made ${new Date(createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}
