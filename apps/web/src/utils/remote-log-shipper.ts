import {
  WEB_LOG_UNKNOWN_RELEASE,
  WEB_LOGS_MAX_BODY_BYTES,
  WEB_LOGS_MAX_COMPONENT_CHARS,
  WEB_LOGS_MAX_EVENTS,
  WEB_LOGS_MAX_MESSAGE_CHARS,
  WEB_LOGS_MAX_META_CHARS,
  WEB_LOGS_MAX_RELEASE_CHARS,
  WEB_LOGS_MAX_REQUEST_ID_CHARS,
  WEB_LOGS_MAX_ROUTE_CHARS,
  WEB_LOGS_MAX_SCOPE_CHARS,
  WEB_LOGS_MAX_SOURCE_CHARS,
  WEB_LOGS_MAX_STACK_CHARS,
  WEB_LOGS_MAX_USER_AGENT_CHARS,
  WEB_LOGS_PATH,
  type WebLogLevel,
} from '@visual-ai/shared';

import { getLastRequestId } from '@/utils/request-id';

/**
 * Batches warn/error log events and ships them to the API's POST /logs.
 *
 * Deliberately uses raw fetch/sendBeacon and `console` (never useFetch or the logger): those
 * would log their own failures back into this queue and loop.
 */

export type RemoteLogLevel = WebLogLevel;
export type RemoteLogSource = 'window.error' | 'unhandledrejection' | 'vue' | 'logger';

export interface RemoteLogEvent {
  level: RemoteLogLevel;
  scope: string;
  message: string;
  meta?: unknown;
  stack?: string;
  timestamp: string;
  route: string;
  release: string;
  userAgent: string;
  requestId?: string;
  source?: RemoteLogSource;
  component?: string;
}

export interface ShipLogInput {
  level: RemoteLogLevel;
  scope: string;
  message: string;
  meta?: unknown;
  source?: RemoteLogSource;
  component?: string;
}

export const FLUSH_INTERVAL_MS = 5_000;
export const FLUSH_BATCH_SIZE = 20;
export const MAX_QUEUE_SIZE = 100;
export const DEDUPE_WINDOW_MS = 5_000;
export const MAX_EVENTS_PER_REQUEST = WEB_LOGS_MAX_EVENTS;
// Server rejects bodies over its cap (413); stay a margin under it, beacon/keepalive quota is ~64KB too.
const BODY_SAFETY_MARGIN_BYTES = 4_096;
export const MAX_BODY_BYTES = WEB_LOGS_MAX_BODY_BYTES - BODY_SAFETY_MARGIN_BYTES;
const LOGS_PATH = WEB_LOGS_PATH;
const TRUNCATION_MARKER = '…[truncated]';
const DEDUPE_PRUNE_THRESHOLD = 200;
const LOG_TAG = '[remote-log]';
const API_SCOPE = 'api';

export interface ShipperConfig {
  enabled: () => boolean;
  endpoint: () => string;
  fetch: typeof fetch;
  sendBeacon: (url: string, data: Blob) => boolean;
  getToken: () => Promise<string | null | undefined>;
  getRoute: () => string;
  now: () => number;
  setTimer: (cb: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

// Lazy import: the auth store pulls in Clerk, which must not load for the logger's other users.
async function defaultGetToken(): Promise<string | null | undefined> {
  const { useAuthStore } = await import('@/stores/auth');
  return useAuthStore().getToken();
}

function buildDefaultConfig(): ShipperConfig {
  return {
    enabled: () => import.meta.env.VITE_REMOTE_LOGS === 'true',
    endpoint: () => `${import.meta.env.VITE_API_BASEPATH}${LOGS_PATH}`,
    fetch: (...args) => globalThis.fetch(...args),
    sendBeacon: (url, data) => navigator.sendBeacon(url, data),
    getToken: defaultGetToken,
    getRoute: () => globalThis.location?.pathname ?? '',
    now: () => Date.now(),
    setTimer: (cb, ms) => setTimeout(cb, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
}

let config: ShipperConfig = buildDefaultConfig();
let queue: RemoteLogEvent[] = [];
let timer: unknown;
let listenersInstalled = false;
let shipping = false;
const recentKeys = new Map<string, number>();

export function isRemoteLoggingEnabled(): boolean {
  return config.enabled();
}

/** Test hook: override any dependency (fetch, sendBeacon, timers, token, enabled...). */
export function configureShipper(overrides: Partial<ShipperConfig>): void {
  config = { ...config, ...overrides };
}

/** Test hook: restore defaults, clear queue/timers/dedupe and detach listeners. */
export function resetShipper(): void {
  if (timer !== undefined) config.clearTimer(timer);
  removeFlushListeners();
  timer = undefined;
  queue = [];
  shipping = false;
  recentKeys.clear();
  config = buildDefaultConfig();
}

export function getQueuedEvents(): readonly RemoteLogEvent[] {
  return queue;
}

/** Result (marker included) is never longer than `max`, so the server's zod caps never reject it. */
function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - TRUNCATION_MARKER.length)}${TRUNCATION_MARKER}`;
}

/** Keeps JSON.stringify({ truncated, preview }) within the meta cap, counting JSON escaping of the preview. */
function previewWithinCap(json: string): { truncated: true; preview: string } {
  let length = Math.min(json.length, WEB_LOGS_MAX_META_CHARS);
  for (;;) {
    const wrapped = { truncated: true as const, preview: json.slice(0, length) };
    const excess = JSON.stringify(wrapped).length - WEB_LOGS_MAX_META_CHARS;
    if (excess <= 0 || length === 0) return wrapped;
    length = Math.max(0, length - excess);
  }
}

function stringifySafely(value: unknown): string | undefined {
  try {
    return JSON.stringify(value);
  } catch (error) {
    console.warn(`${LOG_TAG} meta not serializable, dropping`, error);
    return undefined;
  }
}

function extractStack(meta: unknown): string | undefined {
  if (!meta || typeof meta !== 'object') return undefined;
  const stack = (meta as { stack?: unknown }).stack;
  return typeof stack === 'string' ? stack : undefined;
}

// The stack is promoted to its own field, so drop it from meta to avoid shipping it twice.
function withoutStack(meta: unknown): unknown {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return meta;
  const { stack: _stack, ...rest } = meta as Record<string, unknown>;
  return rest;
}

function capMeta(meta: unknown): unknown {
  if (meta === undefined) return undefined;
  const json = stringifySafely(meta);
  if (json === undefined) return undefined;
  if (json.length <= WEB_LOGS_MAX_META_CHARS) return JSON.parse(json);
  return previewWithinCap(json);
}

function buildEvent(input: ShipLogInput): RemoteLogEvent {
  const stack = extractStack(input.meta);
  const event: RemoteLogEvent = {
    level: input.level,
    scope: truncate(input.scope, WEB_LOGS_MAX_SCOPE_CHARS),
    message: truncate(input.message, WEB_LOGS_MAX_MESSAGE_CHARS),
    timestamp: new Date(config.now()).toISOString(),
    route: truncate(config.getRoute(), WEB_LOGS_MAX_ROUTE_CHARS),
    release: truncate(
      import.meta.env.VITE_RELEASE ?? WEB_LOG_UNKNOWN_RELEASE,
      WEB_LOGS_MAX_RELEASE_CHARS,
    ),
    userAgent: truncate(globalThis.navigator?.userAgent ?? '', WEB_LOGS_MAX_USER_AGENT_CHARS),
  };
  const meta = capMeta(stack ? withoutStack(input.meta) : input.meta);
  if (meta !== undefined) event.meta = meta;
  if (stack) event.stack = truncate(stack, WEB_LOGS_MAX_STACK_CHARS);
  if (input.source)
    event.source = truncate(input.source, WEB_LOGS_MAX_SOURCE_CHARS) as RemoteLogSource;
  if (input.component) event.component = truncate(input.component, WEB_LOGS_MAX_COMPONENT_CHARS);
  // Simplest honest correlation: errors logged by the API scope get the last seen request id.
  const requestId = input.scope === API_SCOPE ? getLastRequestId() : undefined;
  if (requestId) event.requestId = truncate(requestId, WEB_LOGS_MAX_REQUEST_ID_CHARS);
  return event;
}

function isDuplicate(input: ShipLogInput): boolean {
  const now = config.now();
  const key = `${input.level}|${input.scope}|${input.message}`;
  const last = recentKeys.get(key);
  if (last !== undefined && now - last < DEDUPE_WINDOW_MS) return true;
  recentKeys.set(key, now);
  if (recentKeys.size > DEDUPE_PRUNE_THRESHOLD) pruneRecentKeys(now);
  return false;
}

function pruneRecentKeys(now: number): void {
  for (const [key, at] of recentKeys) {
    if (now - at >= DEDUPE_WINDOW_MS) recentKeys.delete(key);
  }
}

/** Entry point called by the logger / global handlers. Never throws. */
export function shipLog(input: ShipLogInput): void {
  if (shipping || !config.enabled()) return;
  // Shipper-related failures must never be shipped back to ourselves.
  if (input.message.includes(LOGS_PATH)) return;
  shipping = true;
  try {
    if (isDuplicate(input)) return;
    enqueue(buildEvent(input));
  } catch (error) {
    console.warn(`${LOG_TAG} failed to queue event`, error);
  } finally {
    shipping = false;
  }
}

function enqueue(event: RemoteLogEvent): void {
  installFlushListeners();
  queue.push(event);
  if (queue.length > MAX_QUEUE_SIZE) queue.splice(0, queue.length - MAX_QUEUE_SIZE);
  if (queue.length >= FLUSH_BATCH_SIZE) {
    void flush();
    return;
  }
  if (timer === undefined) timer = config.setTimer(() => void flush(), FLUSH_INTERVAL_MS);
}

function takeBatches(): string[] {
  const bodies: string[] = [];
  const encoder = new TextEncoder();
  let batch: RemoteLogEvent[] = [];
  const emitBatch = () => {
    if (batch.length) bodies.push(JSON.stringify({ events: batch }));
    batch = [];
  };
  for (const event of queue) {
    const candidate = JSON.stringify({ events: [...batch, event] });
    const tooBig = encoder.encode(candidate).length > MAX_BODY_BYTES;
    if (batch.length >= MAX_EVENTS_PER_REQUEST || (tooBig && batch.length)) emitBatch();
    batch.push(event);
  }
  emitBatch();
  queue = [];
  return bodies;
}

function clearTimerHandle(): void {
  if (timer === undefined) return;
  config.clearTimer(timer);
  timer = undefined;
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const token = await config.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch (error) {
    console.warn(`${LOG_TAG} token unavailable, sending anonymously`, error);
  }
  return headers;
}

/** Timer/size flush: authenticated fetch so the server can attach userId. */
export async function flush(): Promise<void> {
  clearTimerHandle();
  if (!queue.length) return;
  const bodies = takeBatches();
  const headers = await buildAuthHeaders();
  const url = config.endpoint();
  await Promise.all(bodies.map((body) => postBody(url, { method: 'POST', headers, body })));
}

async function postBody(url: string, init: RequestInit): Promise<void> {
  try {
    const response = await config.fetch(url, init);
    if (!response.ok) console.warn(`${LOG_TAG} ${LOGS_PATH} responded ${response.status}`);
  } catch (error) {
    console.warn(`${LOG_TAG} flush failed`, error);
  }
}

/** Page-hide flush: anonymous, text/plain avoids a CORS preflight on the beacon. */
export function flushOnHide(): void {
  clearTimerHandle();
  if (!queue.length) return;
  const url = config.endpoint();
  for (const body of takeBatches()) sendHidden(url, body);
}

function sendHidden(url: string, body: string): void {
  try {
    const queued = config.sendBeacon(url, new Blob([body], { type: 'text/plain' }));
    if (queued) return;
  } catch (error) {
    console.warn(`${LOG_TAG} sendBeacon failed, falling back to keepalive fetch`, error);
  }
  void postBody(url, {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'text/plain' },
    body,
  });
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden') flushOnHide();
}

function installFlushListeners(): void {
  if (listenersInstalled || typeof window === 'undefined') return;
  window.addEventListener('pagehide', flushOnHide);
  document.addEventListener('visibilitychange', onVisibilityChange);
  listenersInstalled = true;
}

function removeFlushListeners(): void {
  if (!listenersInstalled) return;
  window.removeEventListener('pagehide', flushOnHide);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  listenersInstalled = false;
}
