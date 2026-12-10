import { beforeEach, describe, expect, it } from 'vitest';

import {
  REQUEST_ID_HEADER,
  getLastRequestId,
  resetLastRequestId,
  setLastRequestId,
} from '@/utils/request-id';

describe('request-id', () => {
  beforeEach(() => {
    resetLastRequestId();
  });

  it('exposes the header name', () => {
    expect(REQUEST_ID_HEADER).toBe('X-Request-Id');
  });

  it('stores and returns the last id', () => {
    expect(getLastRequestId()).toBeUndefined();
    setLastRequestId('a');
    setLastRequestId('b');
    expect(getLastRequestId()).toBe('b');
  });

  it('ignores empty, null and undefined ids so the previous one survives', () => {
    setLastRequestId('keep');
    setLastRequestId(null);
    setLastRequestId(undefined);
    setLastRequestId('');
    expect(getLastRequestId()).toBe('keep');
  });

  it('resets to undefined', () => {
    setLastRequestId('x');
    resetLastRequestId();
    expect(getLastRequestId()).toBeUndefined();
  });
});
