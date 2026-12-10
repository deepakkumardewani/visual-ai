import { beforeEach, describe, expect, it, vi } from 'vitest';

const getToken = vi.hoisted(() => vi.fn());
const apiLogger = vi.hoisted(() => ({
  debug: vi.fn(),
  error: vi.fn(),
}));
const fetchConfig = vi.hoisted(() => ({ current: null as Record<string, any> | null }));
const createFetch = vi.hoisted(() =>
  vi.fn((config: Record<string, any>) => {
    fetchConfig.current = config;
    return vi.fn();
  }),
);

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ getToken }),
}));

vi.mock('@/utils/logger', () => ({
  apiLogger,
  redactHeaders: (headers: Record<string, string>) => headers,
}));

vi.mock('@vueuse/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@vueuse/core')>();
  return {
    ...actual,
    createFetch,
  };
});

import { CANCELLED_REQUEST, useFetch } from '@/composables/useFetch';
import { getLastRequestId, resetLastRequestId } from '@/utils/request-id';

describe('useFetch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLastRequestId();
  });

  it('exports the abort code and a fetch factory', () => {
    expect(CANCELLED_REQUEST).toBe(20);
    expect(fetchConfig.current).toBeTruthy();
    expect(useFetch).toEqual(expect.any(Function));
  });

  it('attaches a bearer token and logs the request', async () => {
    getToken.mockResolvedValue('tok_abc');
    const config = fetchConfig.current!;
    const options: Record<string | symbol, unknown> = {
      method: 'POST',
      headers: { 'X-Trace': '1' },
    };

    const result = await config.options.beforeFetch({
      url: '/v1/generate',
      options,
    });

    expect((result.options.headers as Record<string, string>).Authorization).toBe('Bearer tok_abc');
    expect((result.options.headers as Record<string, string>).Accept).toBe('application/json');
    expect((result.options.headers as Record<string, string>)['X-Trace']).toBe('1');
    expect(apiLogger.debug).toHaveBeenCalled();
  });

  it('logs successful responses', () => {
    const config = fetchConfig.current!;
    const response = { status: 200, url: 'https://api.example/v1/me' };
    const out = config.options.afterFetch({ data: { ok: true }, response });
    expect(out.data).toEqual({ ok: true });
    expect(apiLogger.debug).toHaveBeenCalledWith('→ 200', { url: response.url });
  });

  it('skips abort errors and logs real failures', () => {
    const config = fetchConfig.current!;
    const aborted = { error: { code: CANCELLED_REQUEST }, options: {} };
    expect(config.options.onFetchError(aborted)).toBe(aborted);
    expect(apiLogger.error).not.toHaveBeenCalled();

    const failed = {
      error: new Error('offline'),
      options: { method: 'GET' },
      url: '/v1/me',
      data: { message: 'down' },
    };
    expect(config.options.onFetchError(failed)).toBe(failed);
    expect(apiLogger.error).toHaveBeenCalled();
  });

  it('logs failures when the context has no options', () => {
    const config = fetchConfig.current!;
    const failed = {
      error: new Error('offline'),
      url: '/v1/generate/image',
      response: { status: 403 },
    };
    expect(() => config.options.onFetchError(failed)).not.toThrow();
    expect(apiLogger.error).toHaveBeenCalledWith(
      expect.stringContaining('GET /v1/generate/image'),
      expect.anything(),
    );
  });

  describe('request id capture', () => {
    const headers = (id: string | null) => ({
      get: (name: string) => (name === 'X-Request-Id' ? id : null),
    });

    it('captures X-Request-Id from successful responses', () => {
      const config = fetchConfig.current!;
      config.options.afterFetch({
        data: {},
        response: { status: 200, url: 'u', headers: headers('req-ok') },
      });
      expect(getLastRequestId()).toBe('req-ok');
    });

    it('keeps the previous id when a response has no header', () => {
      const config = fetchConfig.current!;
      config.options.afterFetch({ data: {}, response: { status: 200, headers: headers('first') } });
      config.options.afterFetch({ data: {}, response: { status: 200, headers: headers(null) } });
      expect(getLastRequestId()).toBe('first');
    });

    it('captures the id from error responses before logging the error', () => {
      const config = fetchConfig.current!;
      let idAtLogTime: string | undefined;
      apiLogger.error.mockImplementationOnce(() => {
        idAtLogTime = getLastRequestId();
      });
      config.options.onFetchError({
        error: new Error('bad'),
        url: '/v1/x',
        response: { status: 500, headers: headers('req-err') },
      });
      expect(idAtLogTime).toBe('req-err');
    });

    it('does not capture an id for aborted requests', () => {
      const config = fetchConfig.current!;
      config.options.onFetchError({
        error: { code: CANCELLED_REQUEST },
        response: { headers: headers('req-abort') },
      });
      expect(getLastRequestId()).toBeUndefined();
    });
  });
});
