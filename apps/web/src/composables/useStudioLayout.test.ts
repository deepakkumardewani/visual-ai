import { nextTick, ref } from 'vue';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  resetStudioIntros,
  STUDIO_LAYOUT_STATE,
  useStudioLayout,
} from '@/composables/useStudioLayout';

function setup(studio = 'music', initial = { count: 0, loaded: false, job: false }) {
  const generationsCount = ref(initial.count);
  const loadComplete = ref(initial.loaded);
  const jobActive = ref(initial.job);
  const layout = useStudioLayout({ studio, generationsCount, loadComplete, jobActive });
  return { generationsCount, loadComplete, jobActive, ...layout };
}

describe('useStudioLayout', () => {
  beforeEach(() => {
    resetStudioIntros();
  });

  it('is loading, never hero, until the load completes', () => {
    const { state, playIntro } = setup();
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.loading);
    expect(playIntro.value).toBe(false);
  });

  it('stays loading even when a job is active or generations exist before load completes', () => {
    const { state } = setup('music', { count: 3, loaded: false, job: true });
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.loading);
  });

  it('is hero and plays the intro when loaded with zero generations', async () => {
    const { state, playIntro, loadComplete } = setup();
    loadComplete.value = true;
    await nextTick();
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.hero);
    expect(playIntro.value).toBe(true);
  });

  it('moves hero to split when a job starts', async () => {
    const { state, loadComplete, jobActive } = setup();
    loadComplete.value = true;
    jobActive.value = true;
    await nextTick();
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.split);
  });

  it('keeps split after a failed first job ends', async () => {
    const { state, loadComplete, jobActive } = setup();
    loadComplete.value = true;
    jobActive.value = true;
    jobActive.value = false;
    await nextTick();
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.split);
  });

  it('keeps split after hero then job start then job end with zero generations', () => {
    const { state, loadComplete, jobActive } = setup('music', {
      count: 0,
      loaded: true,
      job: false,
    });
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.hero);
    jobActive.value = true;
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.split);
    jobActive.value = false;
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.split);
    expect(loadComplete.value).toBe(true);
  });

  it('goes straight to split with no intro when loaded with existing generations', () => {
    const { state, playIntro } = setup('music', { count: 2, loaded: true, job: false });
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.split);
    expect(playIntro.value).toBe(false);
  });

  it('plays the intro once per studio: a revisit with zero generations does not replay', () => {
    const first = setup('video', { count: 0, loaded: true, job: false });
    expect(first.playIntro.value).toBe(true);
    const revisit = setup('video', { count: 0, loaded: true, job: false });
    expect(revisit.state.value).toBe(STUDIO_LAYOUT_STATE.hero);
    expect(revisit.playIntro.value).toBe(false);
  });

  it('tracks the intro independently per studio', () => {
    setup('video', { count: 0, loaded: true, job: false });
    const other = setup('image', { count: 0, loaded: true, job: false });
    expect(other.playIntro.value).toBe(true);
  });

  it('resetStudioIntros lets the intro play again', () => {
    setup('song', { count: 0, loaded: true, job: false });
    resetStudioIntros();
    expect(setup('song', { count: 0, loaded: true, job: false }).playIntro.value).toBe(true);
  });

  it('a split first resolution consumes the intro for that studio', () => {
    setup('tools', { count: 1, loaded: true, job: false });
    const revisit = setup('tools', { count: 0, loaded: true, job: false });
    expect(revisit.state.value).toBe(STUDIO_LAYOUT_STATE.hero);
    expect(revisit.playIntro.value).toBe(false);
  });

  it('does not replay the intro when hero is re-entered after loading toggles', async () => {
    const { state, playIntro, loadComplete } = setup('music', {
      count: 0,
      loaded: true,
      job: false,
    });
    expect(playIntro.value).toBe(true);
    loadComplete.value = false;
    await nextTick();
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.loading);
    loadComplete.value = true;
    await nextTick();
    expect(state.value).toBe(STUDIO_LAYOUT_STATE.hero);
    expect(playIntro.value).toBe(false);
  });

  it('accepts getters as options', () => {
    const layout = useStudioLayout({
      studio: 'getter',
      generationsCount: () => 0,
      loadComplete: () => true,
      jobActive: () => false,
    });
    expect(layout.state.value).toBe(STUDIO_LAYOUT_STATE.hero);
  });
});
