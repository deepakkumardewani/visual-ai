import {
  WEB_LOGS_MAX_COMPONENT_CHARS as MAX_COMPONENT_CHARS,
  WEB_LOGS_MAX_MESSAGE_CHARS as MAX_MESSAGE_CHARS,
  WEB_LOGS_MAX_META_CHARS as MAX_META_CHARS,
  WEB_LOGS_MAX_RELEASE_CHARS as MAX_RELEASE_CHARS,
  WEB_LOGS_MAX_ROUTE_CHARS as MAX_ROUTE_CHARS,
  WEB_LOGS_MAX_SCOPE_CHARS as MAX_SCOPE_CHARS,
  WEB_LOGS_MAX_STACK_CHARS as MAX_STACK_CHARS,
  WEB_LOGS_MAX_USER_AGENT_CHARS as MAX_USER_AGENT_CHARS,
} from '@visual-ai/shared';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import {
  DEDUPE_WINDOW_MS,
  FLUSH_BATCH_SIZE,
  FLUSH_INTERVAL_MS,
  MAX_BODY_BYTES,
  MAX_EVENTS_PER_REQUEST,
  MAX_QUEUE_SIZE,
  configureShipper,
  flush,
  flushOnHide,
  getQueuedEvents,
  resetShipper,
  shipLog,
  type RemoteLogEvent,
  type ShipLogInput,
} from '@/utils/remote-log-shipper';
import { resetLastRequestId, setLastRequestId } from '@/utils/request-id';

const ENDPOINT = 'https://api.test/logs';

function input(message: string, overrides: Partial<ShipLogInput> = {}): ShipLogInput {
  return { level: 'error', scope: 'app', message, ...overrides };
}

function bodyOf(call: unknown[]): { events: RemoteLogEvent[] } {
  return JSON.parse((call[1] as RequestInit).body as string);
}

function okResponse(): Response {
  return { ok: true, status: 204 } as Response;
}

describe('remote-log-shipper', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let beaconMock: Mock<(url: string, data: Blob) => boolean>;
  let nowValue: number;

  beforeEach(() => {
    vi.useFakeTimers();
    resetShipper();
    resetLastRequestId();
    nowValue = 1_000_000;
    fetchMock = vi.fn().mockResolvedValue(okResponse());
    beaconMock = vi.fn<(url: string, data: Blob) => boolean>().mockReturnValue(true);
    configureShipper({
      enabled: () => true,
      endpoint: () => ENDPOINT,
      fetch: fetchMock as unknown as typeof fetch,
      sendBeacon: beaconMock,
      getToken: async () => 'tok_123',
      getRoute: () => '/route',
      now: () => nowValue,
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    resetShipper();
    resetLastRequestId();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  describe('enabled gate', () => {
    it('does nothing and installs no listeners when disabled by default env', async () => {
      resetShipper();
      vi.stubEnv('VITE_REMOTE_LOGS', '');
      const globalFetch = vi.spyOn(globalThis, 'fetch');
      const sendBeacon = vi.fn();
      Object.defineProperty(navigator, 'sendBeacon', { value: sendBeacon, configurable: true });
      const winListen = vi.spyOn(window, 'addEventListener');
      const docListen = vi.spyOn(document, 'addEventListener');

      shipLog(input('nope'));
      await flush();
      flushOnHide();
      await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS * 2);

      expect(getQueuedEvents()).toHaveLength(0);
      expect(globalFetch).not.toHaveBeenCalled();
      expect(sendBeacon).not.toHaveBeenCalled();
      expect(winListen).not.toHaveBeenCalled();
      expect(docListen).not.toHaveBeenCalled();
    });

    it('enables when VITE_REMOTE_LOGS is "true"', () => {
      resetShipper();
      vi.stubEnv('VITE_REMOTE_LOGS', 'true');
      shipLog(input('on'));
      expect(getQueuedEvents()).toHaveLength(1);
    });
  });

  describe('event shape', () => {
    it('builds an event with route, release, userAgent and timestamp', () => {
      shipLog(input('hello', { source: 'logger', component: 'Foo' }));
      const [event] = getQueuedEvents();
      expect(event).toMatchObject({
        level: 'error',
        scope: 'app',
        message: 'hello',
        route: '/route',
        source: 'logger',
        component: 'Foo',
        timestamp: new Date(nowValue).toISOString(),
        userAgent: navigator.userAgent,
      });
    });

    it('uses VITE_RELEASE when set and falls back to "unknown"', () => {
      vi.stubEnv('VITE_RELEASE', 'abc123');
      shipLog(input('with release'));
      expect(getQueuedEvents()[0].release).toBe('abc123');

      vi.stubEnv('VITE_RELEASE', undefined as unknown as string);
      shipLog(input('without release'));
      expect(getQueuedEvents()[1].release).toBe('unknown');
    });

    it('default getRoute excludes query string and hash', () => {
      resetShipper();
      configureShipper({ enabled: () => true, fetch: fetchMock as unknown as typeof fetch });
      window.history.pushState({}, '', '/create/image?prompt=secret#section');
      try {
        shipLog(input('route check'));
        expect(getQueuedEvents()[0].route).toBe('/create/image');
      } finally {
        window.history.pushState({}, '', '/');
      }
    });

    it('attaches the last request id to api-scope events only', () => {
      setLastRequestId('req-42');
      shipLog(input('api failed', { scope: 'api' }));
      shipLog(input('app failed', { scope: 'app' }));
      const [apiEvent, appEvent] = getQueuedEvents();
      expect(apiEvent.requestId).toBe('req-42');
      expect(appEvent.requestId).toBeUndefined();
    });

    it('omits requestId on api events when none was captured', () => {
      shipLog(input('api failed', { scope: 'api' }));
      expect(getQueuedEvents()[0].requestId).toBeUndefined();
    });
  });

  describe('caps', () => {
    it('truncates long messages', () => {
      shipLog(input('m'.repeat(MAX_MESSAGE_CHARS * 3)));
      const { message } = getQueuedEvents()[0];
      expect(message.startsWith('m'.repeat(MAX_MESSAGE_CHARS - 20))).toBe(true);
      expect(message.length).toBeLessThanOrEqual(MAX_MESSAGE_CHARS);
      expect(message).toContain('[truncated]');
    });

    it('promotes meta.stack to a truncated stack field and removes it from meta', () => {
      shipLog(
        input('with stack', { meta: { name: 'Error', stack: 's'.repeat(MAX_STACK_CHARS * 2) } }),
      );
      const event = getQueuedEvents()[0];
      expect(event.stack!.length).toBeLessThanOrEqual(MAX_STACK_CHARS);
      expect(event.stack).toContain('[truncated]');
      expect(event.meta).toEqual({ name: 'Error' });
    });

    it('replaces oversized meta with a truncated preview', () => {
      shipLog(input('big meta', { meta: { blob: 'x'.repeat(MAX_META_CHARS * 2) } }));
      const meta = getQueuedEvents()[0].meta as { truncated: boolean; preview: string };
      expect(meta.truncated).toBe(true);
      expect(JSON.stringify(meta).length).toBeLessThanOrEqual(MAX_META_CHARS);
    });

    it('keeps the wrapped meta preview within the cap even when JSON escaping inflates it', () => {
      shipLog(input('quotes', { meta: { blob: '"'.repeat(MAX_META_CHARS * 2) } }));
      const meta = getQueuedEvents()[0].meta as { truncated: boolean; preview: string };
      expect(meta.truncated).toBe(true);
      expect(JSON.stringify(meta).length).toBeLessThanOrEqual(MAX_META_CHARS);
    });

    it('truncates every capped field to within its shared cap', () => {
      vi.stubEnv('VITE_RELEASE', 'r'.repeat(MAX_RELEASE_CHARS * 2));
      const long = (n: number) => 'z'.repeat(n * 3);
      configureShipper({ getRoute: () => long(MAX_ROUTE_CHARS) });
      vi.stubGlobal('navigator', { userAgent: long(MAX_USER_AGENT_CHARS) });
      shipLog(
        input(long(MAX_MESSAGE_CHARS), {
          scope: long(MAX_SCOPE_CHARS),
          component: long(MAX_COMPONENT_CHARS),
          meta: { stack: long(MAX_STACK_CHARS) },
        }),
      );
      const e = getQueuedEvents()[0];
      expect(e.message.length).toBeLessThanOrEqual(MAX_MESSAGE_CHARS);
      expect(e.scope.length).toBeLessThanOrEqual(MAX_SCOPE_CHARS);
      expect(e.route.length).toBeLessThanOrEqual(MAX_ROUTE_CHARS);
      expect(e.userAgent.length).toBeLessThanOrEqual(MAX_USER_AGENT_CHARS);
      expect(e.release.length).toBeLessThanOrEqual(MAX_RELEASE_CHARS);
      expect(e.component!.length).toBeLessThanOrEqual(MAX_COMPONENT_CHARS);
      expect(e.stack!.length).toBeLessThanOrEqual(MAX_STACK_CHARS);
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it('keeps small meta intact and drops unserializable meta without throwing', () => {
      shipLog(input('small', { meta: { a: 1 } }));
      const circular: Record<string, unknown> = {};
      circular.self = circular;
      expect(() => shipLog(input('circular', { meta: circular }))).not.toThrow();
      const [small, circ] = getQueuedEvents();
      expect(small.meta).toEqual({ a: 1 });
      expect(circ.meta).toBeUndefined();
      expect(console.warn).toHaveBeenCalled();
    });
  });

  describe('batching', () => {
    it('flushes immediately when the batch size is reached', async () => {
      for (let i = 0; i < FLUSH_BATCH_SIZE - 1; i++) shipLog(input(`e${i}`));
      expect(fetchMock).not.toHaveBeenCalled();

      shipLog(input('last'));
      expect(getQueuedEvents()).toHaveLength(0);
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      expect(bodyOf(fetchMock.mock.calls[0]).events).toHaveLength(FLUSH_BATCH_SIZE);
    });

    it('flushes after the interval when under the batch size', async () => {
      shipLog(input('a'));
      shipLog(input('b'));
      await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS - 1);
      expect(fetchMock).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(bodyOf(fetchMock.mock.calls[0]).events.map((e) => e.message)).toEqual(['a', 'b']);
      expect(getQueuedEvents()).toHaveLength(0);
    });

    it('arms a single timer per batch and re-arms after a flush', async () => {
      shipLog(input('a'));
      shipLog(input('b'));
      expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS);
      expect(vi.getTimerCount()).toBe(0);
      shipLog(input('c'));
      expect(vi.getTimerCount()).toBe(1);
    });

    it('flush with an empty queue sends nothing', async () => {
      await flush();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('dedupe', () => {
    it('drops identical level/scope/message inside the window', () => {
      shipLog(input('same'));
      nowValue += DEDUPE_WINDOW_MS - 1;
      shipLog(input('same'));
      expect(getQueuedEvents()).toHaveLength(1);
    });

    it('re-ships after the window and treats differing level/scope as distinct', () => {
      shipLog(input('same'));
      shipLog(input('same', { level: 'warn' }));
      shipLog(input('same', { scope: 'api' }));
      expect(getQueuedEvents()).toHaveLength(3);

      nowValue += DEDUPE_WINDOW_MS;
      shipLog(input('same'));
      expect(getQueuedEvents()).toHaveLength(4);
    });
  });

  describe('queue and request limits', () => {
    // Size-triggered flush keeps the live queue under 20, so the 100/50 limits are only
    // reachable by pre-filling the (exposed) queue array; they are defensive guards.
    function fillQueue(count: number): void {
      const queue = getQueuedEvents() as RemoteLogEvent[];
      for (let i = 0; i < count; i++) {
        queue.push({
          level: 'error',
          scope: 'app',
          message: `pre${i}`,
          timestamp: 't',
          route: '/',
          release: 'r',
          userAgent: 'ua',
        });
      }
    }

    it('drops the oldest events beyond the queue cap', async () => {
      fillQueue(MAX_QUEUE_SIZE);
      shipLog(input('newest'));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());

      const messages = fetchMock.mock.calls.flatMap((c) => bodyOf(c).events.map((e) => e.message));
      expect(messages).toHaveLength(MAX_QUEUE_SIZE);
      expect(messages[0]).toBe('pre1');
      expect(messages.at(-1)).toBe('newest');
    });

    it('splits requests at the per-request event cap', async () => {
      fillQueue(MAX_EVENTS_PER_REQUEST * 2 + 5);
      await flush();
      const sizes = fetchMock.mock.calls.map((c) => bodyOf(c).events.length);
      expect(sizes).toEqual([MAX_EVENTS_PER_REQUEST, MAX_EVENTS_PER_REQUEST, 5]);
    });

    it('splits requests so no body exceeds the byte cap and no event is lost', async () => {
      const total = 12;
      for (let i = 0; i < total; i++) {
        shipLog(
          input(`big${i}-${'m'.repeat(MAX_MESSAGE_CHARS)}`, {
            meta: { stack: 's'.repeat(MAX_STACK_CHARS), blob: 'x'.repeat(MAX_META_CHARS) },
          }),
        );
      }
      await flush();

      expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
      let shipped = 0;
      for (const call of fetchMock.mock.calls) {
        const body = (call[1] as RequestInit).body as string;
        expect(new TextEncoder().encode(body).length).toBeLessThanOrEqual(MAX_BODY_BYTES);
        shipped += JSON.parse(body).events.length;
      }
      expect(shipped).toBe(total);
    });
  });

  describe('fetch flush', () => {
    it('posts JSON with a bearer token', async () => {
      shipLog(input('auth'));
      await flush();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(ENDPOINT);
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok_123',
      });
      expect(JSON.parse(init.body as string).events[0].message).toBe('auth');
    });

    it('sends anonymously when getToken returns null', async () => {
      configureShipper({ getToken: async () => null });
      shipLog(input('anon'));
      await flush();
      expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual({
        'Content-Type': 'application/json',
      });
    });

    it('sends anonymously when getToken throws', async () => {
      configureShipper({
        getToken: async () => {
          throw new Error('clerk down');
        },
      });
      shipLog(input('anon2'));
      await flush();
      expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual({
        'Content-Type': 'application/json',
      });
      expect(console.warn).toHaveBeenCalled();
    });
  });

  describe('page hide', () => {
    function setVisibility(state: DocumentVisibilityState): void {
      Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    }

    afterEach(() => {
      Reflect.deleteProperty(document, 'visibilityState');
    });

    it('pagehide flushes via sendBeacon with a text/plain blob', async () => {
      shipLog(input('bye'));
      window.dispatchEvent(new Event('pagehide'));

      expect(beaconMock).toHaveBeenCalledTimes(1);
      const [url, blob] = beaconMock.mock.calls[0] as [string, Blob];
      expect(url).toBe(ENDPOINT);
      expect(blob.type).toBe('text/plain');
      expect(JSON.parse(await blob.text()).events[0].message).toBe('bye');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(getQueuedEvents()).toHaveLength(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('visibilitychange to hidden flushes; visible does not', () => {
      shipLog(input('vis'));
      setVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(beaconMock).not.toHaveBeenCalled();

      setVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(beaconMock).toHaveBeenCalledTimes(1);
    });

    it('falls back to keepalive fetch when sendBeacon returns false', () => {
      beaconMock.mockReturnValue(false);
      shipLog(input('fallback'));
      flushOnHide();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(ENDPOINT);
      expect(init.keepalive).toBe(true);
      expect(init.headers).toEqual({ 'Content-Type': 'text/plain' });
    });

    it('falls back to keepalive fetch when sendBeacon throws or is missing', () => {
      beaconMock.mockImplementation(() => {
        throw new TypeError('no beacon');
      });
      shipLog(input('throws'));
      flushOnHide();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      configureShipper({ sendBeacon: undefined as unknown as () => boolean });
      shipLog(input('missing'));
      flushOnHide();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect((fetchMock.mock.calls[1][1] as RequestInit).keepalive).toBe(true);
    });

    it('does nothing on hide with an empty queue', () => {
      flushOnHide();
      expect(beaconMock).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('resetShipper detaches the listeners', () => {
      shipLog(input('x'));
      resetShipper();
      configureShipper({ enabled: () => true, sendBeacon: beaconMock });
      window.dispatchEvent(new Event('pagehide'));
      expect(beaconMock).not.toHaveBeenCalled();
    });
  });

  describe('no recursion', () => {
    it('warns on console only when the fetch rejects', async () => {
      fetchMock.mockRejectedValue(new Error('network'));
      shipLog(input('will fail'));
      await flush();

      expect(console.warn).toHaveBeenCalledTimes(1);
      expect(getQueuedEvents()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS * 2);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('warns on console only for a non-2xx response', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 500 } as Response);
      shipLog(input('server down'));
      await flush();

      expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('500'));
      expect(getQueuedEvents()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS * 2);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('never ships events that mention the /logs path', () => {
      shipLog(input('POST /logs → 500'));
      shipLog(input('request to https://api.test/logs failed', { scope: 'api' }));
      expect(getQueuedEvents()).toHaveLength(0);
    });
  });
});
