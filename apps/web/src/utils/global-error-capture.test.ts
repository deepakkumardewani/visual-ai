import { createApp, type App, type ComponentPublicInstance } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installGlobalErrorCapture } from '@/utils/global-error-capture';
import { configureShipper, getQueuedEvents, resetShipper } from '@/utils/remote-log-shipper';

function fakeInstance(name?: string): ComponentPublicInstance {
  return { $options: name ? { name } : {} } as unknown as ComponentPublicInstance;
}

describe('installGlobalErrorCapture', () => {
  let app: App;
  let target: EventTarget;
  let previous: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetShipper();
    configureShipper({
      enabled: () => true,
      fetch: vi.fn() as unknown as typeof fetch,
      getRoute: () => '/r',
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    app = createApp({});
    previous = vi.fn();
    app.config.errorHandler = previous as unknown as typeof app.config.errorHandler;
    target = new EventTarget();
    installGlobalErrorCapture(app, target as unknown as Window);
  });

  afterEach(() => {
    resetShipper();
    vi.restoreAllMocks();
  });

  it('ships window error events with message, stack and source', () => {
    const error = new Error('kaboom');
    target.dispatchEvent(new ErrorEvent('error', { message: 'Uncaught Error: kaboom', error }));

    const [event] = getQueuedEvents();
    expect(event).toMatchObject({
      level: 'error',
      scope: 'global',
      message: 'Uncaught Error: kaboom',
      source: 'window.error',
      stack: error.stack,
    });
    expect(event.meta).toEqual({ name: 'Error' });
  });

  it('falls back to the error message when the event has none', () => {
    target.dispatchEvent(new ErrorEvent('error', { error: new Error('inner') }));
    expect(getQueuedEvents()[0].message).toBe('inner');
  });

  it('ships unhandled rejections with Error reasons', () => {
    const reason = new Error('rejected');
    target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }));

    expect(getQueuedEvents()[0]).toMatchObject({
      level: 'error',
      scope: 'global',
      message: 'rejected',
      source: 'unhandledrejection',
      stack: reason.stack,
    });
  });

  it('ships non-Error rejection reasons as strings without a stack', () => {
    target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason: 'plain' }));

    const [event] = getQueuedEvents();
    expect(event.message).toBe('plain');
    expect(event.stack).toBeUndefined();
    expect(event.meta).toEqual({ value: 'plain' });
  });

  it('ships Vue errors with component and source, logs to console and chains the previous handler', () => {
    const error = new Error('render failed');
    const instance = fakeInstance('MyWidget');
    app.config.errorHandler!(error, instance, 'render function');

    expect(console.error).toHaveBeenCalledWith(error);
    expect(previous).toHaveBeenCalledWith(error, instance, 'render function');
    expect(getQueuedEvents()[0]).toMatchObject({
      level: 'error',
      scope: 'global',
      message: 'render failed (render function)',
      source: 'vue',
      component: 'MyWidget',
      stack: error.stack,
    });
  });

  it('uses "anonymous" when the component has no name or instance', () => {
    app.config.errorHandler!(new Error('a'), fakeInstance(), 'setup');
    app.config.errorHandler!(new Error('b'), null, 'setup');
    expect(getQueuedEvents().map((e) => e.component)).toEqual(['anonymous', 'anonymous']);
  });

  it('works when no previous Vue handler existed', () => {
    const bare = createApp({});
    installGlobalErrorCapture(bare, new EventTarget() as unknown as Window);
    expect(() => bare.config.errorHandler!(new Error('x'), null, 'setup')).not.toThrow();
  });

  it('defaults the target to window', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    installGlobalErrorCapture(createApp({}));
    expect(addSpy.mock.calls.map((c) => c[0])).toEqual(['error', 'unhandledrejection']);
  });
});
