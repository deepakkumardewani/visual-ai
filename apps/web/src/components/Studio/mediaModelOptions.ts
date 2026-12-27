/** Registry-driven helpers behind the media model picker and its details pane (kept out of the SFCs so specs can import them). */
import {
  MEDIA_PROMPT_MAX_CHARS,
  MODEL_REGISTRY,
  type MediaCostInput,
  type MediaModelConfig,
  type MediaModelKey,
  type ModelKind,
} from '@visual-ai/shared';

import { mediaCredits } from '@/utils/mediaCredits';
import { formatTimeCode } from '@/utils/timeCode';

/** What the composer currently holds, so the picker can show what carries over (R22). */
export interface MediaDraftSummary {
  promptChars?: number;
  lyricsChars?: number;
  textChars?: number;
  /** Requested length; null means Auto (the model's default). */
  durationSec?: number | null;
}

/** Why a model cannot be used from this studio, plus a short row badge ("Song"). */
export interface MediaModelUnavailable {
  reason: string;
  badge: string;
}

export type DraftNoteTone = 'carry' | 'unused' | 'over' | 'empty';

export interface DraftNote {
  field: string;
  tone: DraftNoteTone;
  text: string;
}

/** Length value of the segmented control; `auto` defers to the model's default length. */
export const AUTO_LENGTH = 'auto';

export type LengthChoice = number | typeof AUTO_LENGTH;

const SECONDS_PER_MINUTE = 60;
/** Candidate length presets (seconds); the model's maximum is always appended. */
const LENGTH_PRESETS_SEC = [5, 10, 15, 30, 60, 120] as const;
const MAX_LENGTH_PRESETS = 3;

const KIND_TAG: Record<ModelKind, string> = {
  image: 'Image',
  music: 'Instrumental only',
  song: 'Vocals and lyrics',
  tts: 'Speech',
  video: 'Video',
  tool: 'Tool',
};

const numberFormat = new Intl.NumberFormat('en-US');

function mediaOf(key: MediaModelKey): MediaModelConfig | undefined {
  return MODEL_REGISTRY[key].media;
}

/** Input names the registry uses for a prompt; Minimax Music calls it `stylePrompt`. */
const PROMPT_INPUT_FIELDS = ['prompt', 'stylePrompt'] as const;

function acceptsInput(media: MediaModelConfig | undefined, field: string): boolean {
  return Boolean(media && field in media.inputs);
}

function acceptsPrompt(media: MediaModelConfig | undefined): boolean {
  return PROMPT_INPUT_FIELDS.some((field) => acceptsInput(media, field));
}

function formatSeconds(seconds: number): string {
  if (seconds < SECONDS_PER_MINUTE) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  return formatTimeCode(seconds);
}

function formatChars(count: number): string {
  return `${numberFormat.format(count)} characters`;
}

/** Only models whose length is a user input get a Length control; fixed-length models get none. */
export function adjustableLength(key: MediaModelKey) {
  const media = mediaOf(key);
  const range = media?.durationSec;
  if (!range || range.min === range.max || !acceptsInput(media, 'durationSec')) return null;
  return range;
}

/** Auto, up to three presets inside the model's range, then its maximum (Stable Audio: 0:30, 1:00, 2:00, 3:10). */
export function lengthOptions(key: MediaModelKey): { label: string; value: LengthChoice }[] {
  const range = adjustableLength(key);
  if (!range) return [];
  const presets = LENGTH_PRESETS_SEC.filter((sec) => sec >= range.min && sec < range.max).slice(
    -MAX_LENGTH_PRESETS,
  );
  return [
    { label: 'Auto', value: AUTO_LENGTH },
    ...[...presets, range.max].map((sec) => ({ label: formatTimeCode(sec), value: sec })),
  ];
}

/** Seconds a run will produce for a length choice (Auto resolves to the model default). */
export function resolvedLength(key: MediaModelKey, choice: LengthChoice): number | undefined {
  const range = mediaOf(key)?.durationSec;
  if (!range) return undefined;
  return choice === AUTO_LENGTH ? range.default : Math.min(range.max, Math.max(range.min, choice));
}

/** The composer's cost input for a model at a picked length: what Generate would be charged on. */
export type CostInputFor = (key: MediaModelKey, length: LengthChoice) => MediaCostInput;

export interface ModelQuote {
  /** null when the input cannot be priced yet. */
  credits: number | null;
  /** Seconds the price or the run covers; undefined for models with no length. */
  seconds?: number;
}

/** The picker's price for one model, from the same input and function as the Generate button. */
export function quoteModel(
  key: MediaModelKey,
  length: LengthChoice,
  costInput: CostInputFor,
): ModelQuote {
  const input = costInput(key, length);
  return {
    credits: mediaCredits(key, input),
    seconds: input.kind === 'seconds' ? input.durationSec : resolvedLength(key, length),
  };
}

/** A length the model's segmented control offers; anything else falls back to Auto. */
export function lengthFor(key: MediaModelKey, choice: LengthChoice): LengthChoice {
  return lengthOptions(key).some((option) => option.value === choice) ? choice : AUTO_LENGTH;
}

/** The headline limit for a row tag ("Up to 3:10", "Up to 3,500 lyrics"). */
export function headlineLimit(key: MediaModelKey): string | null {
  const media = mediaOf(key);
  if (!media) return null;
  if (media.durationSec) return `Up to ${formatTimeCode(media.durationSec.max)}`;
  if (media.lyrics) return `Up to ${numberFormat.format(media.lyrics.max)} lyric chars`;
  if (media.textLimit) return `Up to ${numberFormat.format(media.textLimit)} chars`;
  return null;
}

function lengthSpec(media: MediaModelConfig): string | null {
  const range = media.durationSec;
  if (!range) return null;
  if (range.min === range.max) return `${formatTimeCode(range.max)} per clip`;
  return `${formatSeconds(range.min)} to ${formatTimeCode(range.max)}, or Auto`;
}

/** Spec table rows read straight from the registry limits. */
const PRICE_SAMPLE_CHARS = 1000;

/** Speech is billed by length, so its rate is quoted the way the script counter counts. */
function speechRate(key: MediaModelKey): string | null {
  if (!mediaOf(key)?.voices) return null;
  const credits = mediaCredits(key, { kind: 'chars', chars: PRICE_SAMPLE_CHARS });
  return credits === null ? null : `${credits} credits per ${formatChars(PRICE_SAMPLE_CHARS)}`;
}

export function specRows(key: MediaModelKey): { term: string; value: string }[] {
  const media = mediaOf(key);
  if (!media) return [];
  const rows: { term: string; value: string | null }[] = [
    { term: 'Length', value: lengthSpec(media) },
    {
      term: 'Prompt',
      value: acceptsPrompt(media)
        ? `Up to ${formatChars(media.prompt?.max ?? MEDIA_PROMPT_MAX_CHARS)}`
        : null,
    },
    { term: 'Lyrics', value: media.lyrics ? `Up to ${formatChars(media.lyrics.max)}` : null },
    { term: 'Script', value: media.textLimit ? `Up to ${formatChars(media.textLimit)}` : null },
    { term: 'Price', value: speechRate(key) },
  ];
  return rows.filter((row): row is { term: string; value: string } => row.value !== null);
}

interface DraftField {
  field: string;
  value: number | undefined;
  supported: boolean;
  limit: number | undefined;
  format: (value: number) => string;
}

function draftFields(key: MediaModelKey, draft: MediaDraftSummary): DraftField[] {
  const media = mediaOf(key);
  return [
    {
      field: 'Prompt',
      value: draft.promptChars,
      supported: acceptsPrompt(media),
      limit: media?.prompt?.max ?? MEDIA_PROMPT_MAX_CHARS,
      format: formatChars,
    },
    {
      field: 'Lyrics',
      value: draft.lyricsChars,
      supported: Boolean(media?.lyrics),
      limit: media?.lyrics?.max,
      format: formatChars,
    },
    {
      field: 'Script',
      value: draft.textChars,
      supported: Boolean(media?.textLimit),
      limit: media?.textLimit,
      format: formatChars,
    },
    {
      field: 'Length',
      value: draft.durationSec ?? undefined,
      supported: adjustableLength(key) !== null,
      limit: media?.durationSec?.max,
      format: formatTimeCode,
    },
  ];
}

/**
 * Model-switch rules (R22): drafts are never changed by the picker. Supported fields carry over,
 * unsupported ones read "not used by <model>", and over-limit ones are flagged, not truncated.
 */
export function draftNotes(key: MediaModelKey, draft: MediaDraftSummary): DraftNote[] {
  const title = MODEL_REGISTRY[key].label;
  return draftFields(key, draft)
    .filter((entry) => entry.value !== undefined && entry.value > 0)
    .map(({ field, value = 0, supported, limit, format }): DraftNote => {
      if (!supported) return { field, tone: 'unused', text: `${field} not used by ${title}` };
      if (limit !== undefined && value > limit) {
        return {
          field,
          tone: 'over',
          text: `${field} is ${format(value)}, over the ${format(limit)} limit. Kept as written.`,
        };
      }
      return { field, tone: 'carry', text: `${field}, ${format(value)}, carries over` };
    });
}

/** What an unfilled field says: Length has a default (or the model decides it), the others are simply unwritten. */
function emptyNoteText(key: MediaModelKey, entry: DraftField): string {
  const title = MODEL_REGISTRY[key].label;
  if (entry.field === 'Length') {
    if (entry.supported) return 'Length, Auto';
    return mediaOf(key)?.durationSec ? `Length, fixed by ${title}` : `Length, set by ${title}`;
  }
  return entry.supported ? `${entry.field}, nothing yet` : `${entry.field} not used by ${title}`;
}

/**
 * One line per field the studio tracks, written or not, so the list keeps its height while the
 * draft and the highlighted model change (R86). A field the studio never passes is left out.
 */
export function draftLines(key: MediaModelKey, draft: MediaDraftSummary): DraftNote[] {
  const written = new Map(draftNotes(key, draft).map((note) => [note.field, note]));
  const tracked: Record<string, boolean> = {
    Prompt: draft.promptChars !== undefined,
    Lyrics: draft.lyricsChars !== undefined,
    Script: draft.textChars !== undefined,
    Length: draft.durationSec !== undefined,
  };
  return draftFields(key, draft)
    .filter(({ field }) => tracked[field])
    .map(
      (entry): DraftNote =>
        written.get(entry.field) ?? {
          field: entry.field,
          tone: 'empty',
          text: emptyNoteText(key, entry),
        },
    );
}

/** Short comparison facts for a model row, from the catalog and the registry limits. */
export function rowFacts(key: MediaModelKey, bestAt?: string): string[] {
  const singsLyrics = Boolean(mediaOf(key)?.lyrics);
  return [bestAt, singsLyrics ? kindTag(key) : null, headlineLimit(key)].filter(
    (fact): fact is string => Boolean(fact),
  );
}

export interface LockedSetting {
  label: string;
  value: string;
  hint: string;
}

/**
 * The settings slot for models without an adjustable Length: a read-only frame in the control's
 * place, so every model shows the same settings section (and the pane keeps its height, R86).
 */
export function lockedSetting(
  key: MediaModelKey,
  options: {
    title: string;
    unavailable?: MediaModelUnavailable;
    /** The studio has a length control, so a model that picks its own length says so. */
    tracksLength?: boolean;
  },
): LockedSetting | null {
  const { title, unavailable, tracksLength = false } = options;
  if (unavailable) {
    return { label: 'Settings', value: `${unavailable.badge} studio`, hint: 'Not adjustable here' };
  }
  if (adjustableLength(key)) return null;
  const range = mediaOf(key)?.durationSec;
  if (!range) {
    return tracksLength ? { label: 'Length', value: 'Auto', hint: `Set by ${title}` } : null;
  }
  return { label: 'Length', value: formatTimeCode(range.max), hint: `Fixed by ${title}` };
}

/** Neutral mark for providers without a brand logo, chosen by what the model makes. */
export function mediaGlyph(key: MediaModelKey): 'voice' | 'video' | undefined {
  if (mediaOf(key)?.voices) return 'voice';
  return MODEL_REGISTRY[key].kind === 'video' ? 'video' : undefined;
}

export function kindTag(key: MediaModelKey): string {
  return KIND_TAG[MODEL_REGISTRY[key].kind ?? 'image'];
}

/** What the picker emits on Use model: the chosen model and its length. */
export interface MediaModelChoice {
  modelKey: MediaModelKey;
  length: LengthChoice;
}
