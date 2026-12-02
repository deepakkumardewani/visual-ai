import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';

/**
 * Query params Clerk's dev-instance redirect appends. Only server SDKs consume them; clerk-js
 * just strips them from the URL once it loads.
 */
export const CLERK_HANDSHAKE_PARAMS = ['__clerk_handshake', '__clerk_handshake_nonce'] as const;

/**
 * Removes Clerk handshake params before any other guard runs.
 *
 * clerk-js strips them itself, but the router's first navigation awaits the flag fetch and then
 * writes `to.fullPath` back with history.replace, restoring the param clerk-js already removed.
 * Cleaning the route up front leaves nothing for the router to restore.
 */
export function clerkHandshakeGuard(
  to: Pick<RouteLocationNormalized, 'path' | 'query' | 'hash'>,
): true | RouteLocationRaw {
  if (!CLERK_HANDSHAKE_PARAMS.some((param) => param in to.query)) return true;
  const query = { ...to.query };
  for (const param of CLERK_HANDSHAKE_PARAMS) delete query[param];
  return { path: to.path, query, hash: to.hash, replace: true };
}
