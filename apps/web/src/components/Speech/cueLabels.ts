/**
 * What cues a model performs and how they are named. Kept free of the editor so the model picker
 * can list cues without loading it.
 */
import {
  findUnsupportedTags,
  TTS_DIRECTION_PRESETS,
  TTS_TAGS,
  type SpeechModelKey,
  type TtsTagGroup,
  type TtsTagNode,
} from '@visual-ai/shared';

export const DEFAULT_PAUSE_SEC = 1;

/** The group a chip belongs to; pause and direction are groups of their own. */
export function tagGroup(tag: TtsTagNode): TtsTagGroup {
  if (tag.type === 'pause') return 'pause';
  if (tag.type === 'direction') return 'direction';
  return TTS_TAGS.find((definition) => definition.id === tag.id)?.group ?? 'non-verbal';
}

export function tagLabel(tag: TtsTagNode): string {
  if (tag.type === 'pause') return 'pause';
  if (tag.type === 'direction') return 'direction';
  return tag.id.replace(/-/g, ' ');
}

// ── Tags a model offers ─────────────────────────────────────────────────────

export interface TtsTagItem {
  key: string;
  label: string;
  group: TtsTagGroup;
  node: TtsTagNode;
}

function itemFor(node: TtsTagNode, label = tagLabel(node)): TtsTagItem {
  return { key: `${node.type}:${label}`, label, group: tagGroup(node), node };
}

/** Every tag the model can express; direction expands to its presets (Inworld 2 only). */
export function tagItemsForModel(model: SpeechModelKey): TtsTagItem[] {
  return TTS_TAGS.flatMap((definition): TtsTagItem[] => {
    if (definition.kind === 'direction') {
      const presets = TTS_DIRECTION_PRESETS.map((text) =>
        itemFor({ type: 'direction', text }, `direction: ${text}`),
      );
      return findUnsupportedTags([{ type: 'direction', text: 'x' }], model).length ? [] : presets;
    }
    const node: TtsTagNode =
      definition.kind === 'pause'
        ? { type: 'pause', seconds: DEFAULT_PAUSE_SEC }
        : { type: 'tag', id: definition.id as Extract<TtsTagNode, { type: 'tag' }>['id'] };
    return findUnsupportedTags([node], model).length ? [] : [itemFor(node)];
  });
}

/** Menu order; keyboard order follows it because the list itself is sorted. */
const GROUP_ORDER: readonly TtsTagGroup[] = [
  'pause',
  'delivery',
  'emotion',
  'non-verbal',
  'direction',
];

/** The model's tags with each group kept together, in the order every cue menu shows them. */
export function groupedTagItems(model: SpeechModelKey): TtsTagItem[] {
  const items = tagItemsForModel(model);
  return GROUP_ORDER.flatMap((group) => items.filter((item) => item.group === group));
}

export function filterTagItems(items: readonly TtsTagItem[], query: string): TtsTagItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => item.label.toLowerCase().includes(needle));
}

export const CUE_GROUP_LABELS: Record<TtsTagGroup, string> = {
  pause: 'Pause',
  delivery: 'Delivery',
  emotion: 'Emotion',
  'non-verbal': 'Sounds',
  direction: 'Direction',
};

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A direction reads as its own words; its "direction:" prefix only repeats the group heading. */
export function cueLabel({ node, label }: TtsTagItem): string {
  return sentenceCase(node.type === 'direction' ? node.text : label);
}

export interface CueGroup {
  group: TtsTagGroup;
  /** `index` is the item's place in the flat list, which is what keyboard selection counts. */
  entries: { item: TtsTagItem; index: number }[];
}

/** Splits an already grouped list into headed sections without changing its order. */
export function cueGroups(items: readonly TtsTagItem[]): CueGroup[] {
  const groups: CueGroup[] = [];
  items.forEach((item, index) => {
    const last = groups[groups.length - 1];
    if (last?.group === item.group) last.entries.push({ item, index });
    else groups.push({ group: item.group, entries: [{ item, index }] });
  });
  return groups;
}
