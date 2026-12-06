import { describe, expect, it, vi } from 'vitest';

import { RETURN_POLL } from './constants';
import {
  nextBackoffDelay,
  pollWithBackoff,
  readPaymentReturn,
  stripPaymentReturnParams,
  type PollCheckResult,
} from './paymentReturn';

describe('readPaymentReturn', () => {
  it('returns null when the query is not a payment return', () => {
    expect(readPaymentReturn({})).toBeNull();
    expect(readPaymentReturn({ status: 'succeeded' })).toBeNull();
    expect(readPaymentReturn({ tab: 'history' })).toBeNull();
  });

  it.each([
    ['succeeded', 'succeeded'],
    ['active', 'succeeded'],
    ['SUCCEEDED', 'succeeded'],
    ['failed', 'failed'],
    ['expired', 'failed'],
    ['cancelled', 'cancelled'],
    ['canceled', 'cancelled'],
    ['processing', 'pending'],
    [undefined, 'pending'],
  ])('maps status %s to %s', (status, expected) => {
    expect(readPaymentReturn({ payment_id: 'pay_1', status: status ?? null })?.status).toBe(
      expected,
    );
  });

  it('flags subscription returns', () => {
    expect(readPaymentReturn({ subscription_id: 'sub_1', status: 'active' })).toEqual({
      status: 'succeeded',
      isSubscription: true,
      paymentId: null,
    });
    expect(readPaymentReturn({ payment_id: 'pay_1', status: 'succeeded' })?.isSubscription).toBe(
      false,
    );
  });

  it('reads the first value of repeated params', () => {
    expect(readPaymentReturn({ payment_id: ['pay_1', 'pay_2'], status: ['failed'] })?.status).toBe(
      'failed',
    );
  });
});

describe('stripPaymentReturnParams', () => {
  it('removes payment_id, subscription_id, status and email but keeps other params', () => {
    const query = {
      payment_id: 'pay_1',
      subscription_id: 'sub_1',
      status: 'succeeded',
      email: 'a@b.c',
      tab: 'history',
    };
    expect(stripPaymentReturnParams(query)).toEqual({ tab: 'history' });
    expect(query.payment_id).toBe('pay_1');
  });
});

describe('nextBackoffDelay', () => {
  it('doubles up to the cap', () => {
    expect(nextBackoffDelay(1000)).toBe(2000);
    expect(nextBackoffDelay(4000)).toBe(RETURN_POLL.MAX_DELAY_MS);
    expect(nextBackoffDelay(RETURN_POLL.MAX_DELAY_MS)).toBe(RETURN_POLL.MAX_DELAY_MS);
  });
});

function fakeClock() {
  let current = 0;
  const sleeps: number[] = [];
  return {
    now: () => current,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      current += ms;
    },
    sleeps,
  };
}

describe('pollWithBackoff', () => {
  it('stops as soon as the check settles', async () => {
    const clock = fakeClock();
    const results: PollCheckResult[] = ['pending', 'pending', 'confirmed'];
    const check = vi.fn(async () => results.shift() ?? 'pending');

    const result = await pollWithBackoff({ check, now: clock.now, sleep: clock.sleep });

    expect(result).toBe('confirmed');
    expect(check).toHaveBeenCalledTimes(3);
    expect(clock.sleeps).toEqual([1000, 2000]);
  });

  it('returns failed without retrying', async () => {
    const clock = fakeClock();
    const check = vi.fn(async (): Promise<PollCheckResult> => 'failed');

    expect(await pollWithBackoff({ check, now: clock.now, sleep: clock.sleep })).toBe('failed');
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('backs off exponentially, caps the delay and times out at the total cap', async () => {
    const clock = fakeClock();
    const check = vi.fn(async (): Promise<PollCheckResult> => 'pending');

    const result = await pollWithBackoff({
      check,
      timeoutMs: 30_000,
      now: clock.now,
      sleep: clock.sleep,
    });

    expect(result).toBe('timeout');
    expect(clock.sleeps.slice(0, 5)).toEqual([1000, 2000, 4000, 8000, 8000]);
    expect(clock.sleeps.reduce((sum, ms) => sum + ms, 0)).toBe(30_000);
  });
});
