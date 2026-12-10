import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiLogger, createLogger, logger, redactHeaders } from '@/utils/logger';

describe('createLogger', () => {
  beforeEach(() => {
    vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('emits scoped messages with a level prefix', () => {
    const log = createLogger('helpers');
    log.error('delete failed', { imageId: 'img_1' });

    expect(console.error).toHaveBeenCalledTimes(1);
    const [prefix, message, meta] = vi.mocked(console.error).mock.calls[0];
    expect(prefix).toMatch(/ERROR\s+helpers$/);
    expect(message).toBe('delete failed');
    expect(meta).toEqual({ imageId: 'img_1' });
  });

  it('serializes Error meta to name, message, and stack', () => {
    const log = createLogger('api');
    const err = new Error('boom');
    log.error('request failed', err);

    expect(vi.mocked(console.error).mock.calls[0][2]).toEqual({
      name: 'Error',
      message: 'boom',
      stack: err.stack,
    });
  });

  it('serializes fetch-like errors with statusCode and data', () => {
    const log = createLogger('api');
    log.warn('bad request', {
      name: 'FetchError',
      message: 'Bad Request',
      statusCode: 400,
      data: { message: 'invalid' },
      stack: 'stack',
    });

    expect(vi.mocked(console.warn).mock.calls[0][2]).toEqual({
      name: 'FetchError',
      message: 'Bad Request',
      statusCode: 400,
      data: { message: 'invalid' },
      stack: 'stack',
    });
  });

  it('omits meta when it is undefined', () => {
    // spyOn on an already-spied method returns the existing spy from beforeEach
    const infoSpy = vi.spyOn(console, 'info');
    const log = createLogger('app');
    log.info('ready');

    expect(infoSpy.mock.calls[0]).toHaveLength(2);
  });

  it('exports default app and api loggers', () => {
    const debugSpy = vi.spyOn(console, 'debug');
    const infoSpy = vi.spyOn(console, 'info');
    logger.debug('boot');
    apiLogger.info('ping');
    expect(debugSpy.mock.calls[0][0]).toMatch(/app$/);
    expect(infoSpy.mock.calls[0][0]).toMatch(/api$/);
  });
});

describe('redactHeaders', () => {
  it('masks Authorization in either casing', () => {
    expect(
      redactHeaders({
        Authorization: 'Bearer secret',
        authorization: 'Bearer other',
        Accept: 'application/json',
      }),
    ).toEqual({
      Authorization: '***',
      authorization: '***',
      Accept: 'application/json',
    });
  });

  it('returns an empty object when headers are omitted', () => {
    expect(redactHeaders()).toEqual({});
  });

  it('does not mutate the original headers object', () => {
    const headers = { Authorization: 'Bearer secret' };
    redactHeaders(headers);
    expect(headers.Authorization).toBe('Bearer secret');
  });
});

describe('remote shipping from the logger', () => {
  async function load(logLevel?: string) {
    vi.resetModules();
    if (logLevel !== undefined) vi.stubEnv('VITE_LOG_LEVEL', logLevel);
    const shipper = await import('@/utils/remote-log-shipper');
    const loggerModule = await import('@/utils/logger');
    shipper.configureShipper({
      enabled: () => true,
      fetch: vi.fn() as unknown as typeof fetch,
      getRoute: () => '/r',
    });
    return { shipper, ...loggerModule };
  }

  beforeEach(() => {
    vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('queues only warn and error, never debug or info', async () => {
    const { shipper, createLogger } = await load('debug');
    const log = createLogger('feature');
    log.debug('d');
    log.info('i');
    log.warn('w');
    log.error('e');

    const events = shipper.getQueuedEvents();
    expect(events.map((e) => [e.level, e.message, e.scope, e.source])).toEqual([
      ['warn', 'w', 'feature', 'logger'],
      ['error', 'e', 'feature', 'logger'],
    ]);
    shipper.resetShipper();
  });

  it('queues nothing when remote logs are disabled', async () => {
    const { shipper, createLogger } = await load('debug');
    shipper.configureShipper({ enabled: () => false });
    createLogger('feature').error('e');
    expect(shipper.getQueuedEvents()).toHaveLength(0);
    shipper.resetShipper();
  });

  it('ships warn even when VITE_LOG_LEVEL=error suppresses the console', async () => {
    const { shipper, createLogger } = await load('error');
    const log = createLogger('feature');
    log.warn('quiet warn');
    log.error('loud error');

    expect(console.warn).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledTimes(1);
    expect(shipper.getQueuedEvents().map((e) => e.message)).toEqual(['quiet warn', 'loud error']);
    shipper.resetShipper();
  });

  it('keeps console output unchanged when shipping', async () => {
    const { shipper, createLogger } = await load('debug');
    createLogger('feature').warn('careful', { a: 1 });
    expect(vi.mocked(console.warn).mock.calls[0][1]).toBe('careful');
    expect(vi.mocked(console.warn).mock.calls[0][2]).toEqual({ a: 1 });
    shipper.resetShipper();
  });

  it('ships serialized Error meta with the stack promoted', async () => {
    const { shipper, createLogger } = await load('debug');
    const err = new Error('boom');
    createLogger('feature').error('failed', err);

    const [event] = shipper.getQueuedEvents();
    expect(event.stack).toBe(err.stack);
    expect(event.meta).toEqual({ name: 'Error', message: 'boom' });
    shipper.resetShipper();
  });
});
