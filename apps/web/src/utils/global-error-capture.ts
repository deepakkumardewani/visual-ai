import { shipLog } from '@/utils/remote-log-shipper';

import type { App, ComponentPublicInstance } from 'vue';

const GLOBAL_SCOPE = 'global';
const UNKNOWN_COMPONENT = 'anonymous';

function describeReason(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

function stackMeta(error: unknown): unknown {
  return error instanceof Error ? { name: error.name, stack: error.stack } : { value: error };
}

function componentName(instance: ComponentPublicInstance | null): string {
  return instance?.$options?.name ?? instance?.$options?.__name ?? UNKNOWN_COMPONENT;
}

/**
 * Ships uncaught errors. The browser already prints window errors and rejections, so only the
 * Vue handler (which swallows errors) re-prints to the console to keep dev debugging unchanged.
 * Handlers call shipLog directly, not the logger, so nothing is printed to the console twice.
 */
export function installGlobalErrorCapture(app: App, target: Window = window): void {
  const previous = app.config.errorHandler;

  app.config.errorHandler = (err, instance, info) => {
    console.error(err);
    shipLog({
      level: 'error',
      scope: GLOBAL_SCOPE,
      message: `${describeReason(err)} (${info})`,
      meta: stackMeta(err),
      source: 'vue',
      component: componentName(instance),
    });
    previous?.(err, instance, info);
  };

  target.addEventListener('error', (event) => {
    shipLog({
      level: 'error',
      scope: GLOBAL_SCOPE,
      message: event.message || describeReason(event.error),
      meta: stackMeta(event.error),
      source: 'window.error',
    });
  });

  target.addEventListener('unhandledrejection', (event) => {
    shipLog({
      level: 'error',
      scope: GLOBAL_SCOPE,
      message: describeReason(event.reason),
      meta: stackMeta(event.reason),
      source: 'unhandledrejection',
    });
  });
}
