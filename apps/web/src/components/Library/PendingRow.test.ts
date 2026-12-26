import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MediaAssetDto } from '@visual-ai/shared';

import PendingRow from './PendingRow.vue';
import TrackRow from './TrackRow.vue';

vi.mock('@/utils/peaks', () => ({
  cachedPeaks: vi.fn(() => null),
  placeholderPeaks: vi.fn(() => [0.5, 0.5, 0.5]),
}));

const asset = {
  id: 'pending-done-1',
  type: 'audio',
  feature: 'music',
  modelKey: 'm',
  title: 'Finished',
  url: 'https://cdn.test/f.mp3',
  creditsCharged: 1,
  saved: true,
} as MediaAssetDto;

type Props = Partial<InstanceType<typeof PendingRow>['$props']>;

function mountRow(props: Props = {}) {
  return mount(PendingRow, {
    props: {
      jobId: 'job-1',
      stage: 'queued',
      elapsedMs: 0,
      kind: 'music',
      ...props,
    },
    global: { stubs: { CoverArt: true, WaveformStrip: true } },
  });
}

const barScale = (wrapper: ReturnType<typeof mountRow>) =>
  wrapper.get('[data-testid="pending-row-bar"]').attributes('style');

describe('PendingRow', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces the stage and carries the job id', () => {
    const wrapper = mountRow({ stage: 'mastering' });
    expect(wrapper.get('[data-testid="pending-row-stage"]').text()).toBe('Mastering');
    expect(wrapper.attributes('data-job-id')).toBe('job-1');
  });

  it('words a speech job as a reading, even while the server masters it', () => {
    const wrapper = mountRow({ kind: 'speech', stage: 'mastering' });
    expect(wrapper.get('[data-testid="pending-row-stage"]').text()).toBe('Reading');
    expect(wrapper.text()).toContain("We'll keep your audio.");
    expect(wrapper.text()).not.toMatch(/Composing|Mastering/);
  });

  it.each([
    ['queued', 0.08],
    ['composing', 0.4],
    ['mastering', 0.75],
    ['saving', 0.92],
  ] as const)('fills the %s stage to %s without a server fraction', (stage, fill) => {
    expect(barScale(mountRow({ stage }))).toContain(`scaleX(${fill})`);
  });

  it('follows a reported fraction, clamped between the queued floor and full', () => {
    expect(barScale(mountRow({ progress: 0.5 }))).toContain('scaleX(0.5)');
    expect(barScale(mountRow({ progress: 0 }))).toContain('scaleX(0.08)');
    expect(barScale(mountRow({ progress: 4 }))).toContain('scaleX(1)');
    expect(barScale(mountRow({ stage: 'composing', progress: Number.NaN }))).toContain(
      'scaleX(0.4)',
    );
  });

  it('marks earlier steps done, the current one now, and later ones next', () => {
    const wrapper = mountRow({ stage: 'mastering' });
    const steps = wrapper.findAll('p[aria-hidden="true"] > span');
    expect(steps.map((step) => step.text())).toEqual([
      'Queued',
      'Composing',
      'Mastering',
      'Saving',
    ]);
    expect(steps[0]!.classes()).toContain('tw-text-ink-muted');
    expect(steps[1]!.classes()).toContain('tw-text-ink-muted');
    expect(steps[2]!.classes()).toContain('tw-font-semibold');
    expect(steps[3]!.classes()).toContain('tw-text-ink-faint');
    expect(steps[0]!.find('svg').exists()).toBe(true);
    expect(steps[2]!.find('svg').exists()).toBe(false);
  });

  it('keeps the clock counting between server reports and restarts it on a report', async () => {
    const wrapper = mountRow({ elapsedMs: 5000 });
    expect(wrapper.text()).toContain('0:05');
    await vi.advanceTimersByTimeAsync(3000);
    expect(wrapper.text()).toContain('0:08');
    await wrapper.setProps({ elapsedMs: 20000 });
    expect(wrapper.text()).toContain('0:20');
  });

  it('shows the leave-page hint only when not compact', () => {
    expect(mountRow().text()).toContain('You can leave this page.');
    expect(mountRow({ compact: true }).text()).not.toContain('You can leave this page.');
  });

  it('swaps to the finished TrackRow, stops the clock and re-emits its events', async () => {
    const wrapper = mountRow({
      elapsedMs: 1000,
      queue: [asset],
      compact: true,
    });
    expect(wrapper.find('[data-testid="pending-row-stage"]').exists()).toBe(true);
    await wrapper.setProps({ asset });
    const row = wrapper.getComponent(TrackRow);
    expect(wrapper.find('[data-testid="pending-row-stage"]').exists()).toBe(false);
    expect(row.props()).toMatchObject({ asset, compact: true, tag: 'div' });

    const anchor = document.createElement('button');
    row.vm.$emit('favorite', asset, true);
    row.vm.$emit('more', asset, anchor);
    row.vm.$emit('open', asset, anchor);
    expect(wrapper.emitted('favorite')).toEqual([[asset, true]]);
    expect(wrapper.emitted('more')).toEqual([[asset, anchor]]);
    expect(wrapper.emitted('open')).toEqual([[asset, anchor]]);
  });
});
