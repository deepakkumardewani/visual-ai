/**
 * Pure, non-destructive edit model for the audio editor. Every position is in seconds on the
 * ORIGINAL file; an edit only changes which segments are kept and which fades are applied, and
 * nothing touches audio data until export.
 */

/** Undo steps kept; the oldest is dropped when the next edit would exceed it. */
export const EDIT_HISTORY_LIMIT = 100;
/** Upper bound on waveform peak buckets, so a long file never draws an unbounded canvas. */
export const EDITOR_PEAK_BUCKETS = 2000;
/** Smallest selectable region; shorter selections are widened to this. */
export const MIN_REGION_SEC = 0.1;
/** Longest fade the start and end tiles offer. */
export const MAX_EDGE_FADE_SEC = 10;
export const DEFAULT_GAIN_DB = 0;
export const DEFAULT_SPEED = 1;
/** Positions closer than this are the same edge; float maths never lands exactly. */
const EDGE_EPSILON_SEC = 1e-6;

export interface TimeRange {
  start: number;
  end: number;
}

export type FadeKind = 'in' | 'out';

export interface Fade extends TimeRange {
  kind: FadeKind;
}

/** A fade as the user made it, before trims and cuts hide parts of it. */
interface SourceFade extends Fade {
  /** Made at the start or end of the kept audio, so it follows that edge when it moves. */
  anchored: boolean;
}

/**
 * What the user did, unclipped. `segments` and `fades` are derived from it, so moving a trim
 * handle back out finds every cut and fade again.
 */
interface EditSource {
  bounds: TimeRange;
  cuts: TimeRange[];
  fades: SourceFade[];
}

export interface EditState {
  /** Kept ranges of the original, sorted and non-overlapping. */
  segments: TimeRange[];
  fades: Fade[];
  normalize: boolean;
  /** Volume change on export; absent means DEFAULT_GAIN_DB. */
  gainDb?: number;
  /** Playback speed on export (pitch follows); absent means DEFAULT_SPEED. */
  speed?: number;
  /** Absent until the first edit; then it is read back from `segments` and `fades`. */
  source?: EditSource;
}

export interface EditHistory {
  past: EditState[];
  present: EditState;
  future: EditState[];
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export function createEditState(duration: number): EditState {
  const end = Math.max(duration, 0);
  return { segments: end > 0 ? [{ start: 0, end }] : [], fades: [], normalize: false };
}

export const gainDbOf = (state: EditState) => state.gainDb ?? DEFAULT_GAIN_DB;
export const speedOf = (state: EditState) => state.speed ?? DEFAULT_SPEED;

/** Seconds of the original that are kept, before speed is applied. */
export function keptDuration(state: EditState): number {
  return state.segments.reduce((total, { start, end }) => total + (end - start), 0);
}

/** Length of the exported file. */
export function outputDuration(state: EditState): number {
  return keptDuration(state) / speedOf(state);
}

/** Outer edges of the kept audio, or null once everything is removed. */
export function keptBounds(state: EditState): TimeRange | null {
  const first = state.segments[0];
  const last = state.segments.at(-1);
  return first && last ? { start: first.start, end: last.end } : null;
}

/** Ranges of the original that the edit leaves out. */
export function removedRanges(state: EditState, duration: number): TimeRange[] {
  const gaps: TimeRange[] = [];
  let cursor = 0;
  for (const segment of state.segments) {
    if (segment.start > cursor) gaps.push({ start: cursor, end: segment.start });
    cursor = segment.end;
  }
  if (cursor < duration) gaps.push({ start: cursor, end: duration });
  return gaps;
}

/** Exact sample count of the edited output; each boundary is rounded once so cuts never drift. */
export function outputSampleCount(state: EditState, sampleRate: number): number {
  const kept = state.segments.reduce(
    (total, { start, end }) =>
      total + (Math.round(end * sampleRate) - Math.round(start * sampleRate)),
    0,
  );
  return Math.round(kept / speedOf(state));
}

/** Clamps a region into [0, duration] with at least MIN_REGION_SEC of length. */
export function normalizeRegion(region: TimeRange, duration: number): TimeRange {
  const start = clamp(
    Math.min(region.start, region.end),
    0,
    Math.max(duration - MIN_REGION_SEC, 0),
  );
  const end = clamp(Math.max(region.start, region.end), start + MIN_REGION_SEC, duration);
  return { start, end: Math.max(end, start) };
}

function clipRange(range: TimeRange, bounds: TimeRange): TimeRange | null {
  const start = Math.max(range.start, bounds.start);
  const end = Math.min(range.end, bounds.end);
  return end > start ? { start, end } : null;
}

function subtractRange(range: TimeRange, hole: TimeRange): TimeRange[] {
  const pieces: TimeRange[] = [];
  if (hole.start > range.start)
    pieces.push({ start: range.start, end: Math.min(hole.start, range.end) });
  if (hole.end < range.end) pieces.push({ start: Math.max(hole.end, range.start), end: range.end });
  return pieces.filter((piece) => piece.end > piece.start);
}

function keepFadesWithin(fades: Fade[], segments: TimeRange[]): Fade[] {
  return fades.flatMap((fade) =>
    segments.flatMap((segment) => {
      const clipped = clipRange(fade, segment);
      return clipped ? [{ ...fade, ...clipped }] : [];
    }),
  );
}

const isSameTime = (a: number, b: number) => Math.abs(a - b) < EDGE_EPSILON_SEC;

function isSameRanges(a: readonly TimeRange[], b: readonly TimeRange[]): boolean {
  return (
    a.length === b.length &&
    a.every((range, i) => isSameTime(range.start, b[i].start) && isSameTime(range.end, b[i].end))
  );
}

/** The kept segment a fade of `kind` hangs from: the first for fade in, the last for fade out. */
function edgeSegment(segments: TimeRange[], kind: FadeKind): TimeRange | undefined {
  return kind === 'in' ? segments[0] : segments.at(-1);
}

const edgeTime = (range: TimeRange, kind: FadeKind) => (kind === 'in' ? range.start : range.end);

function isEdgeFade(segments: TimeRange[], fade: Fade, kind: FadeKind): boolean {
  const segment = edgeSegment(segments, kind);
  return (
    segment !== undefined &&
    fade.kind === kind &&
    isSameTime(edgeTime(fade, kind), edgeTime(segment, kind))
  );
}

function sourceOf(state: EditState): EditSource {
  if (state.source) return state.source;
  const bounds = keptBounds(state) ?? { start: 0, end: 0 };
  return {
    bounds,
    cuts: removedRanges(state, bounds.end).filter((gap) => gap.start > bounds.start),
    fades: state.fades.map((fade) => ({
      ...fade,
      anchored: isEdgeFade(state.segments, fade, fade.kind),
    })),
  };
}

function segmentsWithin(bounds: TimeRange, cuts: TimeRange[]): TimeRange[] {
  const whole = bounds.end > bounds.start ? [bounds] : [];
  return cuts.reduce(
    (segments, hole) => segments.flatMap((segment) => subtractRange(segment, hole)),
    whole,
  );
}

/** The audible parts of a fade; an anchored one first moves to where its edge is now. */
function visibleFade({ anchored, ...fade }: SourceFade, segments: TimeRange[]): Fade[] {
  const segment = edgeSegment(segments, fade.kind);
  if (!segment) return [];
  const shift = edgeTime(segment, fade.kind) - edgeTime(fade, fade.kind);
  if (!anchored || isSameTime(shift, 0)) return keepFadesWithin([fade], segments);
  // A moved fade stays inside its own segment, so it never starts again after a cut.
  return keepFadesWithin(
    [{ ...fade, start: fade.start + shift, end: fade.end + shift }],
    [segment],
  );
}

function derive(state: EditState, source: EditSource): EditState {
  const segments = segmentsWithin(source.bounds, source.cuts);
  const fades = source.fades.flatMap((fade) => visibleFade(fade, segments));
  return { ...state, segments, fades, source };
}

/** Removing audio under an anchored fade shortens it for good; trim handles only hide it. */
function shortenAnchoredFade(
  fade: SourceFade,
  before: TimeRange[],
  after: TimeRange[],
): SourceFade[] {
  const from = edgeSegment(before, fade.kind);
  const to = edgeSegment(after, fade.kind);
  if (!fade.anchored || !from || !to) return [fade];
  if (isSameTime(edgeTime(from, fade.kind), edgeTime(to, fade.kind))) return [fade];
  const [rest] = keepFadesWithin(visibleFade(fade, before), [to]);
  return rest ? [{ ...rest, anchored: true }] : [];
}

function removeAudio(state: EditState, bounds: TimeRange, cuts: TimeRange[]): EditState {
  const segments = segmentsWithin(bounds, cuts);
  const fades = sourceOf(state).fades.flatMap((fade) =>
    shortenAnchoredFade(fade, state.segments, segments),
  );
  return derive(state, { bounds, cuts, fades });
}

/** Keeps only the audio inside `region`. */
export function trim(state: EditState, region: TimeRange): EditState {
  const { bounds, cuts } = sourceOf(state);
  return removeAudio(state, clipRange(bounds, region) ?? { start: 0, end: 0 }, cuts);
}

/** Removes the audio inside `region`; at an outer edge that is the same as moving the edge. */
export function cut(state: EditState, region: TimeRange): EditState {
  const kept = keptBounds(state);
  if (!kept || !overlapsKept(state, region)) return state;
  const { cuts } = sourceOf(state);
  if (region.start > kept.start && region.end < kept.end)
    return removeAudio(state, kept, [...cuts, region]);
  const start = region.start <= kept.start ? region.end : kept.start;
  const end = region.end >= kept.end ? region.start : kept.end;
  return removeAudio(state, { start, end }, cuts);
}

/** Fades the kept audio of `region`; a repeat on the same range replaces the earlier fade. */
export function addFade(state: EditState, kind: FadeKind, region: TimeRange): EditState {
  const kept = keptBounds(state);
  const range = kept && clipRange(region, kept);
  if (!range) return state;
  const added = { kind, ...range, anchored: isEdgeFade(state.segments, { kind, ...range }, kind) };
  const visible = visibleFade(added, state.segments);
  if (visible.length === 0) return state;
  const source = sourceOf(state);
  const others = source.fades.filter(
    (fade) => fade.kind !== kind || !isSameRanges(visibleFade(fade, state.segments), visible),
  );
  return derive(state, { ...source, fades: [...others, added] });
}

/** Length of the fade at the very start (in) or very end (out) of the kept audio; 0 without one. */
export function edgeFadeSeconds(state: EditState, kind: FadeKind): number {
  const lengths = state.fades
    .filter((fade) => isEdgeFade(state.segments, fade, kind))
    .map((fade) => fade.end - fade.start);
  return Math.max(0, ...lengths);
}

/** Longest fade that fits at that edge. */
export function maxEdgeFadeSeconds(state: EditState, kind: FadeKind): number {
  const segment = edgeSegment(state.segments, kind);
  return segment ? Math.min(MAX_EDGE_FADE_SEC, segment.end - segment.start) : 0;
}

/** Sets the start or end fade; every fade already at that edge goes, so fades never multiply. */
export function setEdgeFade(state: EditState, kind: FadeKind, seconds: number): EditState {
  const segment = edgeSegment(state.segments, kind);
  if (!segment) return state;
  const length = clamp(seconds, 0, maxEdgeFadeSeconds(state, kind));
  const source = sourceOf(state);
  const fades = source.fades.filter(
    (fade) =>
      !visibleFade(fade, state.segments).some((part) => isEdgeFade(state.segments, part, kind)),
  );
  if (length === 0) return derive(state, { ...source, fades });
  const range =
    kind === 'in'
      ? { start: segment.start, end: segment.start + length }
      : { start: segment.end - length, end: segment.end };
  return derive(state, { ...source, fades: [...fades, { kind, ...range, anchored: true }] });
}

/** Limits a trim handle position so some kept audio always stays between the handles. */
export function clampKeptBounds(state: EditState, range: TimeRange, duration: number): TimeRange {
  const first = state.segments[0];
  const last = state.segments.at(-1);
  if (!first || !last) return range;
  const latestStart = Math.max(last.end - MIN_REGION_SEC, last.start);
  const start = clamp(range.start, 0, latestStart);
  const earliestEnd = Math.max(Math.min(first.start + MIN_REGION_SEC, first.end), start);
  return { start, end: clamp(range.end, Math.min(earliestEnd, duration), duration) };
}

/**
 * Moves the outer edges of the kept audio. Unlike `trim` an edge can also move back out, which
 * restores what it had hidden: cuts stay cut, and fades return as they were made.
 */
export function setKeptBounds(state: EditState, range: TimeRange): EditState {
  const source = sourceOf(state);
  const segments = segmentsWithin(range, source.cuts);
  if (state.segments.length === 0 || segments.length === 0) return state;
  if (isSameRanges(segments, state.segments)) return state;
  return derive(state, { ...source, bounds: range });
}

/**
 * Where a keyboard step of an edge should land: past a cut it would stop inside. Without this
 * a step smaller than the cut would leave the edge where it was.
 */
export function stepOverCut(state: EditState, edge: 'start' | 'end', time: number): number {
  const kept = keptBounds(state);
  const isOutward = kept !== null && (edge === 'start' ? time < kept.start : time > kept.end);
  if (!isOutward) return time;
  const hole = sourceOf(state).cuts.find((range) => time > range.start && time < range.end);
  if (!hole) return time;
  const next = edge === 'start' ? hole.start - MIN_REGION_SEC : hole.end + MIN_REGION_SEC;
  return stepOverCut(state, edge, next);
}

export function setGainDb(state: EditState, gainDb: number): EditState {
  return { ...state, gainDb };
}

export function setSpeed(state: EditState, speed: number): EditState {
  return { ...state, speed };
}

export function setNormalize(state: EditState, normalize: boolean): EditState {
  return { ...state, normalize };
}

/** Whether `region` overlaps any kept audio; edits on removed audio would do nothing. */
export function overlapsKept(state: EditState, region: TimeRange): boolean {
  return state.segments.some((segment) => clipRange(segment, region) !== null);
}

/**
 * Where playback should be at `time`: itself inside kept audio, the next kept start inside a
 * removed gap, or null once past the last kept audio.
 */
export function nextPlayableTime(state: EditState, time: number): number | null {
  for (const segment of state.segments) {
    if (time < segment.start) return segment.start;
    if (time < segment.end) return time;
  }
  return null;
}

export function createHistory(initial: EditState): EditHistory {
  return { past: [], present: initial, future: [] };
}

/** Records `next` as the new present; the oldest step falls off past EDIT_HISTORY_LIMIT. */
export function commit(history: EditHistory, next: EditState): EditHistory {
  const past = [...history.past, history.present].slice(-EDIT_HISTORY_LIMIT);
  return { past, present: next, future: [] };
}

export function undo(history: EditHistory): EditHistory {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redo(history: EditHistory): EditHistory {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return {
    past: [...history.past, history.present].slice(-EDIT_HISTORY_LIMIT),
    present: next,
    future: rest,
  };
}

/** Max-abs peak per bucket (0-1); buckets are capped at EDITOR_PEAK_BUCKETS. */
export function computePeaks(samples: Float32Array, buckets = EDITOR_PEAK_BUCKETS): number[] {
  const count = Math.min(
    Math.max(Math.floor(buckets), 1),
    EDITOR_PEAK_BUCKETS,
    samples.length || 1,
  );
  const size = samples.length / count;
  const peaks: number[] = [];
  for (let bucket = 0; bucket < count; bucket++) {
    const from = Math.floor(bucket * size);
    const to = Math.max(Math.floor((bucket + 1) * size), from + 1);
    let peak = 0;
    for (let i = from; i < to && i < samples.length; i++)
      peak = Math.max(peak, Math.abs(samples[i]));
    peaks.push(peak);
  }
  return peaks;
}

/** Quantisation steps per unit of peak height; coarse enough to keep cached rows small. */
export const PEAK_QUANT_STEPS = 100;

/** Rounds each 0-1 peak to a 1/PEAK_QUANT_STEPS step so cached waveforms stay compact. */
export function quantizePeaks(peaks: readonly number[]): number[] {
  return peaks.map(
    (peak) => Math.round(Math.min(Math.max(peak, 0), 1) * PEAK_QUANT_STEPS) / PEAK_QUANT_STEPS,
  );
}
