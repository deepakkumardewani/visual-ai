import type { FeatureFlagKey } from '@visual-ai/shared';
import 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    /** Feature flag that must be on for this route; otherwise the guard redirects to /create. */
    flag?: FeatureFlagKey;
    requiresAuth?: boolean;
    /** Redesigned media screen; see the `data-media-surface` tokens in style.scss. */
    mediaSurface?: boolean;
  }
}
