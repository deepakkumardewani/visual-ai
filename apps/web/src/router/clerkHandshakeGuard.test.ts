import { describe, expect, it } from 'vitest';

import { clerkHandshakeGuard } from '@/router/clerkHandshakeGuard';

describe('clerkHandshakeGuard', () => {
  it('lets routes without handshake params through', () => {
    expect(clerkHandshakeGuard({ path: '/create', query: { a: '1' }, hash: '' })).toBe(true);
  });

  it('strips the handshake and nonce but keeps other query and the hash', () => {
    const result = clerkHandshakeGuard({
      path: '/create',
      query: { __clerk_handshake: 'jwt', __clerk_handshake_nonce: 'n', ref: 'x' },
      hash: '#top',
    });
    expect(result).toEqual({ path: '/create', query: { ref: 'x' }, hash: '#top', replace: true });
  });

  it('does not touch the clerk params clerk-js still needs', () => {
    const result = clerkHandshakeGuard({
      path: '/signup',
      query: { __clerk_handshake: 'jwt', __clerk_ticket: 't', __clerk_status: 'verified' },
      hash: '',
    });
    expect(result).toEqual({
      path: '/signup',
      query: { __clerk_ticket: 't', __clerk_status: 'verified' },
      hash: '',
      replace: true,
    });
  });
});
