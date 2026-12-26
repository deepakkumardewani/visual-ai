import { describe, expect, it } from 'vitest';

import {
  EDITOR_PEAK_BUCKETS,
  EDIT_HISTORY_LIMIT,
  MIN_REGION_SEC,
  addFade,
  clampKeptBounds,
  commit,
  computePeaks,
  createEditState,
  createHistory,
  cut,
  edgeFadeSeconds,
  keptBounds,
  keptDuration,
  maxEdgeFadeSeconds,
  nextPlayableTime,
  normalizeRegion,
  outputDuration,
  outputSampleCount,
  overlapsKept,
  redo,
  removedRanges,
  setEdgeFade,
  setGainDb,
  setKeptBounds,
  setNormalize,
  setSpeed,
  stepOverCut,
  trim,
  undo,
  type EditState,
} from '@/utils/audioEditMath';

const SAMPLE_RATE = 44100;

describe('createEditState', () => {
  it('keeps the whole file as one segment', () => {
    expect(createEditState(5)).toEqual({
      segments: [{ start: 0, end: 5 }],
      fades: [],
      normalize: false,
    });
  });

  it('has no segments for an empty or negative duration', () => {
    expect(createEditState(0).segments).toEqual([]);
    expect(createEditState(-3).segments).toEqual([]);
  });
});

describe('trim and cut', () => {
  it('trim keeps only the region (AC1)', () => {
    const state = trim(createEditState(10), { start: 2, end: 6 });
    expect(state.segments).toEqual([{ start: 2, end: 6 }]);
    expect(outputDuration(state)).toBe(4);
  });

  it('trim to a region outside the audio leaves nothing', () => {
    const state = trim(createEditState(10), { start: 12, end: 14 });
    expect(state.segments).toEqual([]);
    expect(outputDuration(state)).toBe(0);
  });

  it('cut removes the middle and splits the segment', () => {
    const state = cut(createEditState(10), { start: 3, end: 5 });
    expect(state.segments).toEqual([
      { start: 0, end: 3 },
      { start: 5, end: 10 },
    ]);
    expect(outputDuration(state)).toBe(8);
  });

  it('cut at the start or end leaves one piece', () => {
    expect(cut(createEditState(10), { start: 0, end: 4 }).segments).toEqual([
      { start: 4, end: 10 },
    ]);
    expect(cut(createEditState(10), { start: 7, end: 10 }).segments).toEqual([
      { start: 0, end: 7 },
    ]);
  });

  it('cut of the whole file leaves nothing', () => {
    expect(cut(createEditState(10), { start: 0, end: 10 }).segments).toEqual([]);
  });

  it('cut that overlaps a gap only removes remaining audio', () => {
    const once = cut(createEditState(10), { start: 3, end: 5 });
    const twice = cut(once, { start: 4, end: 7 });
    expect(twice.segments).toEqual([
      { start: 0, end: 3 },
      { start: 7, end: 10 },
    ]);
  });

  it('cut outside every segment changes nothing', () => {
    const state = createEditState(10);
    expect(cut(state, { start: 12, end: 15 }).segments).toEqual(state.segments);
  });

  it('does not mutate the input state', () => {
    const state = createEditState(10);
    cut(state, { start: 3, end: 5 });
    expect(state.segments).toEqual([{ start: 0, end: 10 }]);
  });
});

describe('outputSampleCount', () => {
  it('counts exact samples for the whole file', () => {
    expect(outputSampleCount(createEditState(5), SAMPLE_RATE)).toBe(220500);
  });

  it('counts exact samples after trim', () => {
    const state = trim(createEditState(5), { start: 1, end: 3 });
    expect(outputSampleCount(state, SAMPLE_RATE)).toBe(88200);
  });

  it('counts exact samples after cut', () => {
    const state = cut(createEditState(5), { start: 1, end: 2 });
    expect(outputSampleCount(state, SAMPLE_RATE)).toBe(176400);
  });

  it('rounds each boundary once so fractional cuts do not drift', () => {
    // 0.00001s * 44100 = 0.441 -> 0; 0.00003s * 44100 = 1.323 -> 1
    const state = trim(createEditState(1), { start: 0.00001, end: 0.00003 });
    expect(outputSampleCount(state, SAMPLE_RATE)).toBe(1);
  });

  it('is zero for an empty state', () => {
    expect(outputSampleCount(createEditState(0), SAMPLE_RATE)).toBe(0);
  });
});

describe('addFade', () => {
  it('adds a fade inside kept audio', () => {
    const state = addFade(createEditState(10), 'in', { start: 0, end: 2 });
    expect(state.fades).toEqual([{ kind: 'in', start: 0, end: 2 }]);
  });

  it('replaces a repeated fade on the same range and kind', () => {
    const once = addFade(createEditState(10), 'out', { start: 8, end: 10 });
    const twice = addFade(once, 'out', { start: 8, end: 10 });
    expect(twice.fades).toHaveLength(1);
  });

  it('keeps a fade of the other kind on the same range', () => {
    const once = addFade(createEditState(10), 'out', { start: 8, end: 10 });
    const both = addFade(once, 'in', { start: 8, end: 10 });
    expect(both.fades.map((fade) => fade.kind)).toEqual(['out', 'in']);
  });

  it('drops fades that fall entirely into removed audio', () => {
    const faded = addFade(createEditState(10), 'in', { start: 4, end: 6 });
    const cutAway = cut(faded, { start: 3, end: 7 });
    expect(cutAway.fades).toEqual([]);
  });

  it('clips a fade to the kept audio after a cut', () => {
    const faded = addFade(createEditState(10), 'in', { start: 2, end: 6 });
    const clipped = cut(faded, { start: 4, end: 8 });
    expect(clipped.fades).toEqual([{ kind: 'in', start: 2, end: 4 }]);
  });
});

describe('setNormalize', () => {
  it('sets the flag without touching segments', () => {
    const state = setNormalize(createEditState(4), true);
    expect(state.normalize).toBe(true);
    expect(state.segments).toEqual([{ start: 0, end: 4 }]);
  });
});

describe('overlapsKept', () => {
  const state = cut(createEditState(10), { start: 3, end: 5 });

  it('is true for a region touching kept audio', () => {
    expect(overlapsKept(state, { start: 2, end: 4 })).toBe(true);
  });

  it('is false for a region only inside the removed gap', () => {
    expect(overlapsKept(state, { start: 3, end: 5 })).toBe(false);
  });
});

describe('normalizeRegion', () => {
  it('orders swapped edges', () => {
    expect(normalizeRegion({ start: 6, end: 2 }, 10)).toEqual({ start: 2, end: 6 });
  });

  it('clamps into the file', () => {
    expect(normalizeRegion({ start: -4, end: 99 }, 10)).toEqual({ start: 0, end: 10 });
  });

  it('widens a tiny selection to the minimum length', () => {
    const region = normalizeRegion({ start: 2, end: 2 }, 10);
    expect(region.start).toBe(2);
    expect(region.end).toBeCloseTo(2 + MIN_REGION_SEC, 10);
  });

  it('keeps the minimum length at the end of the file', () => {
    const region = normalizeRegion({ start: 10, end: 10 }, 10);
    expect(region.end).toBe(10);
    expect(region.end - region.start).toBeCloseTo(MIN_REGION_SEC, 10);
  });

  it('never returns end before start for a zero duration', () => {
    expect(normalizeRegion({ start: 1, end: 2 }, 0)).toEqual({ start: 0, end: 0 });
  });
});

describe('nextPlayableTime', () => {
  const state = cut(createEditState(10), { start: 3, end: 5 });

  it('returns the time itself inside kept audio', () => {
    expect(nextPlayableTime(state, 1)).toBe(1);
    expect(nextPlayableTime(state, 6)).toBe(6);
  });

  it('jumps a removed gap to the next kept start', () => {
    expect(nextPlayableTime(state, 4)).toBe(5);
  });

  it('is null past the last kept audio', () => {
    expect(nextPlayableTime(state, 10)).toBeNull();
  });

  it('is null for an empty state', () => {
    expect(nextPlayableTime(createEditState(0), 0)).toBeNull();
  });
});

describe('history', () => {
  const stateWith = (end: number) => createEditState(end);

  it('commit records the present and clears redo', () => {
    const first = commit(createHistory(stateWith(1)), stateWith(2));
    const undone = undo(first);
    const next = commit(undone, stateWith(3));
    expect(next.past).toEqual([stateWith(1)]);
    expect(next.present).toEqual(stateWith(3));
    expect(next.future).toEqual([]);
  });

  it('undo and redo step through edits', () => {
    const edited = commit(createHistory(stateWith(1)), stateWith(2));
    const back = undo(edited);
    expect(back.present).toEqual(stateWith(1));
    expect(back.future).toEqual([stateWith(2)]);
    const forward = redo(back);
    expect(forward.present).toEqual(stateWith(2));
    expect(forward.future).toEqual([]);
  });

  it('undo and redo are no-ops at the ends', () => {
    const history = createHistory(stateWith(1));
    expect(undo(history)).toBe(history);
    expect(redo(history)).toBe(history);
  });

  it('caps the undo stack at EDIT_HISTORY_LIMIT after 101 operations (AC2)', () => {
    let history = createHistory(stateWith(0));
    for (let i = 1; i <= EDIT_HISTORY_LIMIT + 1; i++) history = commit(history, stateWith(i));
    expect(history.past).toHaveLength(EDIT_HISTORY_LIMIT);
    expect(history.present).toEqual(stateWith(EDIT_HISTORY_LIMIT + 1));
    // The oldest step (initial state) was dropped.
    expect(history.past[0]).toEqual(stateWith(1));
  });

  it('redo respects the cap when the stack is full', () => {
    let history = createHistory(stateWith(0));
    for (let i = 1; i <= EDIT_HISTORY_LIMIT; i++) history = commit(history, stateWith(i));
    history = undo(history);
    history = redo(history);
    expect(history.past).toHaveLength(EDIT_HISTORY_LIMIT);
    expect(history.present).toEqual(stateWith(EDIT_HISTORY_LIMIT));
  });

  it('redo trims the past when it would exceed the limit', () => {
    const full = {
      past: Array.from({ length: EDIT_HISTORY_LIMIT }, (_, i) => stateWith(i)),
      present: stateWith(500),
      future: [stateWith(501)],
    };
    const result = redo(full);
    expect(result.past).toHaveLength(EDIT_HISTORY_LIMIT);
    expect(result.past[0]).toEqual(stateWith(1));
  });
});

describe('computePeaks', () => {
  it('takes the max absolute value per bucket', () => {
    const samples = new Float32Array([0.1, -0.5, 0.25, 0.75, -1, 0.5]);
    expect(computePeaks(samples, 3)).toEqual([0.5, 0.75, 1]);
  });

  it('caps buckets at EDITOR_PEAK_BUCKETS for a 5 second fixture (AC6)', () => {
    const samples = new Float32Array(5 * SAMPLE_RATE).fill(0.5);
    expect(computePeaks(samples)).toHaveLength(EDITOR_PEAK_BUCKETS);
  });

  it('caps an oversized bucket request', () => {
    const samples = new Float32Array(10000).fill(0.2);
    expect(computePeaks(samples, 99999)).toHaveLength(EDITOR_PEAK_BUCKETS);
  });

  it('never returns more buckets than samples', () => {
    expect(computePeaks(new Float32Array([0.3, 0.6]), 50)).toEqual([
      expect.closeTo(0.3, 5),
      expect.closeTo(0.6, 5),
    ]);
  });

  it('floors fractional and sub-one bucket counts to at least one', () => {
    expect(computePeaks(new Float32Array([0.5, 1]), 0)).toEqual([1]);
    expect(computePeaks(new Float32Array([0.5, 1]), 1.9)).toEqual([1]);
  });

  it('returns a single zero bucket for empty samples', () => {
    expect(computePeaks(new Float32Array(0))).toEqual([0]);
  });
});

describe('trim handles', () => {
  const EMPTY = cut(createEditState(10), { start: 0, end: 10 });

  it('reports the outer kept edges, or null once everything is removed', () => {
    expect(keptBounds(cut(createEditState(10), { start: 0, end: 2 }))).toEqual({
      start: 2,
      end: 10,
    });
    expect(keptBounds(EMPTY)).toBeNull();
  });

  it('moves an edge in and back out again', () => {
    const trimmed = setKeptBounds(createEditState(10), { start: 2, end: 8 });
    expect(trimmed.segments).toEqual([{ start: 2, end: 8 }]);
    expect(setKeptBounds(trimmed, { start: 1, end: 9 }).segments).toEqual([{ start: 1, end: 9 }]);
  });

  it('keeps a gap cut from the middle', () => {
    const state = cut(createEditState(10), { start: 4, end: 6 });
    expect(removedRanges(setKeptBounds(state, { start: 1, end: 9 }), 10)).toEqual([
      { start: 0, end: 1 },
      { start: 4, end: 6 },
      { start: 9, end: 10 },
    ]);
  });

  it('carries the start and end fades along with the edges', () => {
    const faded = setEdgeFade(setEdgeFade(createEditState(10), 'in', 1.5), 'out', 3);
    const moved = setKeptBounds(faded, { start: 1, end: 8 });
    expect(moved.fades).toEqual([
      { kind: 'in', start: 1, end: 2.5 },
      { kind: 'out', start: 5, end: 8 },
    ]);
  });

  it('returns the same state when nothing moved or nothing is kept', () => {
    const state = createEditState(10);
    expect(setKeptBounds(state, { start: 0, end: 10 })).toBe(state);
    expect(setKeptBounds(EMPTY, { start: 1, end: 2 })).toBe(EMPTY);
  });

  it('never lets the handles cross or leave the file', () => {
    const state = createEditState(10);
    expect(clampKeptBounds(state, { start: 12, end: 10 }, 10)).toEqual({
      start: 10 - MIN_REGION_SEC,
      end: 10,
    });
    expect(clampKeptBounds(state, { start: 0, end: -4 }, 10)).toEqual({
      start: 0,
      end: MIN_REGION_SEC,
    });
    expect(clampKeptBounds(state, { start: -3, end: 14 }, 10)).toEqual({ start: 0, end: 10 });
  });
});

describe('edge fades', () => {
  it('replaces every fade at that edge, including one made from a selection', () => {
    const state = addFade(createEditState(10), 'in', { start: 0, end: 4 });
    expect(edgeFadeSeconds(state, 'in')).toBe(4);
    const next = setEdgeFade(state, 'in', 1.5);
    expect(next.fades).toEqual([{ kind: 'in', start: 0, end: 1.5 }]);
    expect(setEdgeFade(next, 'in', 0).fades).toEqual([]);
  });

  it('leaves fades in the middle alone', () => {
    const state = addFade(createEditState(10), 'out', { start: 4, end: 5 });
    expect(edgeFadeSeconds(state, 'out')).toBe(0);
    expect(setEdgeFade(state, 'out', 2).fades).toHaveLength(2);
  });

  it('fits inside the kept part', () => {
    const state = setKeptBounds(createEditState(10), { start: 0, end: 2 });
    expect(maxEdgeFadeSeconds(state, 'out')).toBe(2);
    expect(edgeFadeSeconds(setEdgeFade(state, 'out', 9), 'out')).toBe(2);
  });

  it('does nothing once everything is removed', () => {
    const empty = cut(createEditState(10), { start: 0, end: 10 });
    expect(setEdgeFade(empty, 'in', 2)).toBe(empty);
    expect(maxEdgeFadeSeconds(empty, 'in')).toBe(0);
  });
});

describe('volume and speed', () => {
  it('speed changes the output length but not how much is kept', () => {
    const state = setSpeed(createEditState(10), 2);
    expect(keptDuration(state)).toBe(10);
    expect(outputDuration(state)).toBe(5);
    expect(outputSampleCount(state, SAMPLE_RATE)).toBe(5 * SAMPLE_RATE);
  });

  it('volume leaves the length alone', () => {
    expect(outputDuration(setGainDb(createEditState(10), 6))).toBe(10);
  });
});

describe('trim handles keep what the user already did', () => {
  const FILE = createEditState(100);
  const start = (state: EditState, to: number) =>
    setKeptBounds(state, { start: to, end: keptBounds(state)!.end });
  const end = (state: EditState, to: number) =>
    setKeptBounds(state, { start: keptBounds(state)!.start, end: to });

  it('keeps a selection fade in when the start handle reaches or enters it', () => {
    const state = addFade(FILE, 'in', { start: 5, end: 8 });
    expect(start(state, 5).fades).toEqual([{ kind: 'in', start: 5, end: 8 }]);
    expect(start(state, 6).fades).toEqual([{ kind: 'in', start: 6, end: 8 }]);
    expect(start(start(start(state, 5), 6), 0).fades).toEqual([{ kind: 'in', start: 5, end: 8 }]);
  });

  it('keeps a selection fade out when the end handle reaches it', () => {
    const state = addFade(FILE, 'out', { start: 80, end: 90 });
    expect(end(state, 90).fades).toEqual([{ kind: 'out', start: 80, end: 90 }]);
    expect(end(end(state, 85), 100).fades).toEqual([{ kind: 'out', start: 80, end: 90 }]);
  });

  it('leaves a long fade in alone when only the end handle moves', () => {
    const state = addFade(FILE, 'in', { start: 0, end: 30 });
    expect(end(state, 99).fades).toEqual([{ kind: 'in', start: 0, end: 30 }]);
    expect(start(state, 10).fades).toEqual([{ kind: 'in', start: 10, end: 40 }]);
  });

  it('gives edge fades their full length back after a very short trim', () => {
    const state = setEdgeFade(setEdgeFade(FILE, 'in', 4), 'out', 6);
    const short = start(state, 98);
    expect(short.fades).toEqual([
      { kind: 'in', start: 98, end: 100 },
      { kind: 'out', start: 98, end: 100 },
    ]);
    expect(start(short, 0).fades).toEqual([
      { kind: 'in', start: 0, end: 4 },
      { kind: 'out', start: 94, end: 100 },
    ]);
  });

  it('brings back a fade the handle passed completely', () => {
    const state = addFade(FILE, 'out', { start: 5, end: 8 });
    expect(start(state, 20).fades).toEqual([]);
    expect(start(start(state, 20), 0).fades).toEqual([{ kind: 'out', start: 5, end: 8 }]);
  });

  it.each([
    ['start', (state: EditState) => start(start(state, 40), 0)],
    ['end', (state: EditState) => end(end(state, 10), 100)],
    ['start, stopping inside the cut', (state: EditState) => start(start(state, 25), 0)],
  ])('keeps a middle cut removed when the %s handle passes it and returns', (_edge, move) => {
    const state = cut(FILE, { start: 20, end: 30 });
    expect(move(state).segments).toEqual([
      { start: 0, end: 20 },
      { start: 30, end: 100 },
    ]);
  });

  it('keeps edits made between two drags', () => {
    const trimmed = start(cut(FILE, { start: 20, end: 30 }), 40);
    const edited = addFade(cut(trimmed, { start: 60, end: 70 }), 'in', { start: 50, end: 55 });
    const back = start(edited, 0);
    expect(back.segments).toEqual([
      { start: 0, end: 20 },
      { start: 30, end: 60 },
      { start: 70, end: 100 },
    ]);
    expect(back.fades).toEqual([{ kind: 'in', start: 50, end: 55 }]);
  });

  it('keeps a middle cut that the Trim tool hid', () => {
    const state = trim(cut(FILE, { start: 20, end: 30 }), { start: 40, end: 80 });
    expect(start(state, 0).segments).toEqual([
      { start: 0, end: 20 },
      { start: 30, end: 80 },
    ]);
  });

  it('a start fade never lands in the middle after a cut at the start', () => {
    const state = cut(setEdgeFade(start(FILE, 10), 'in', 5), { start: 10, end: 12 });
    expect(state.fades).toEqual([{ kind: 'in', start: 12, end: 15 }]);
    expect(start(state, 0).fades).toEqual([{ kind: 'in', start: 0, end: 3 }]);
  });

  it('replaces a partly hidden fade instead of stacking a second one', () => {
    const state = start(addFade(FILE, 'in', { start: 5, end: 8 }), 6);
    expect(addFade(state, 'in', { start: 6, end: 8 }).fades).toEqual([
      { kind: 'in', start: 6, end: 8 },
    ]);
    expect(setEdgeFade(state, 'in', 0).fades).toEqual([]);
  });

  it('changes nothing when a handle stops inside the cut it already sits against', () => {
    const state = start(cut(FILE, { start: 20, end: 30 }), 30);
    expect(start(state, 25)).toBe(state);
  });

  it('steps an edge over the cut it sits against, in both directions', () => {
    const state = cut(FILE, { start: 20, end: 30 });
    expect(stepOverCut(start(state, 40), 'start', 39)).toBe(39);
    expect(stepOverCut(start(state, 30), 'start', 29)).toBeCloseTo(19.9, 5);
    expect(stepOverCut(end(state, 20), 'end', 21)).toBeCloseTo(30.1, 5);
    expect(stepOverCut(state, 'start', 25)).toBe(25);
  });
});
