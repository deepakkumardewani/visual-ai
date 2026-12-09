import { describe, expect, it } from 'vitest';

import { stampPrerenderedRoute } from './prerender.mjs';

describe('stampPrerenderedRoute', () => {
  it('drops the live boot state and records the route the snapshot belongs to', () => {
    const root = document.createElement('html');
    root.setAttribute('data-boot', 'ready');

    stampPrerenderedRoute('/pricing', root);

    expect(root.hasAttribute('data-boot')).toBe(false);
    expect(root.getAttribute('data-prerendered-path')).toBe('/pricing');
  });
});
