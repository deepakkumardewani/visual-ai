/**
 * main.ts
 *
 * Bootstraps plugins then mounts the App`
 */
// Composables
// Plugins
import { registerPlugins } from '@/plugins';
import router from '@/router';
import { useAppStore } from '@/stores/app';
import { mountWhenRouterReady } from '@/utils/bootSplash';

import { createApp } from 'vue';

// Components
import App from './App.vue';

import '@/style.scss';

import { initDodoOverlay } from '@/payments/dodoOverlay';

initDodoOverlay();

const app = createApp(App);

registerPlugins(app);

// Eagerly init the app store so the theme class runs before first paint.
useAppStore();

// Route-derived layout classes (e.g. header padding) must be right on first paint, and the boot
// splash must stay up until the target page itself can render.
void mountWhenRouterReady(app, router);
