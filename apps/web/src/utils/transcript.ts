/**
 * Reads the transcripts the caption tool returns. The model writes one JSON entry per spoken word;
 * SRT and WebVTT are read too. Anything else stays plain text: no timings are ever made up.
 */
import { formatTimeCode } from '@/utils/timeCode';

export interface TranscriptLine {
  start: number;
  end: number;
  text: string;
}

export interface Transcript {
  /** Empty when the transcript carries no timings. */
  lines: TranscriptLine[];
  /** What is shown when there are no lines, and what is copied and downloaded. */
  text: string;
}

const MAX_LINE_CHARS = 64;
/** A pause this long starts a new line. */
const LINE_GAP_SEC = 0.9;
const SENTENCE_END = /[.!?…]["'”’)]*$/;
const CUE_TIMING =
  /((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
const SECONDS_BASE = 60;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toLine(entry: unknown): TranscriptLine | null {
  if (!isRecord(entry)) return null;
  const { start, end } = entry;
  const text = entry.word ?? entry.text;
  if (typeof text !== 'string' || typeof start !== 'number' || typeof end !== 'number') return null;
  return text.trim() ? { start, end, text: text.trim() } : null;
}

function startsNewLine(line: TranscriptLine, next: TranscriptLine): boolean {
  return (
    SENTENCE_END.test(line.text) ||
    next.start - line.end > LINE_GAP_SEC ||
    line.text.length + next.text.length >= MAX_LINE_CHARS
  );
}

function joinWords(words: readonly TranscriptLine[]): TranscriptLine[] {
  const lines: TranscriptLine[] = [];
  for (const word of words) {
    const line = lines.at(-1);
    if (!line || startsNewLine(line, word)) lines.push({ ...word });
    else {
      line.text += ` ${word.text}`;
      line.end = word.end;
    }
  }
  return lines;
}

function parseJson(raw: string): TranscriptLine[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    // Not JSON: one of the other formats.
    return [];
  }
  const entries = isRecord(data) && Array.isArray(data.segments) ? data.segments : data;
  if (!Array.isArray(entries)) return [];
  const parsed = entries.map(toLine).filter((line): line is TranscriptLine => line !== null);
  const isWordLevel = entries.some((entry) => isRecord(entry) && 'word' in entry);
  return isWordLevel ? joinWords(parsed) : parsed;
}

function toSeconds(stamp: string): number {
  return stamp
    .replace(',', '.')
    .split(':')
    .reduce((total, part) => total * SECONDS_BASE + Number(part), 0);
}

function parseCues(raw: string): TranscriptLine[] {
  return raw
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .flatMap((block) => {
      const rows = block.split('\n');
      const timingRow = rows.findIndex((row) => CUE_TIMING.test(row));
      const timing = rows[timingRow]?.match(CUE_TIMING);
      const text = rows
        .slice(timingRow + 1)
        .join(' ')
        .trim();
      if (!timing || !text) return [];
      return [{ start: toSeconds(timing[1]), end: toSeconds(timing[2]), text }];
    });
}

export function parseTranscript(raw: string): Transcript {
  const fromJson = parseJson(raw);
  const lines = fromJson.length ? fromJson : parseCues(raw);
  if (!lines.length) return { lines: [], text: raw };
  return {
    lines,
    text: lines.map((line) => `${formatTimeCode(line.start)}  ${line.text}`).join('\n'),
  };
}

/** The line being spoken; it stays current through the pause after it. -1 before the first. */
export function lineIndexAt(lines: readonly TranscriptLine[], seconds: number): number {
  return lines.findLastIndex((line) => line.start <= seconds);
}
