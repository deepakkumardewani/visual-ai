// Plugins
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import AutoImport from 'unplugin-auto-import/vite';
import Components from 'unplugin-vue-components/vite';
// Utilities
/// <reference types="vitest" />
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vite-plus';

import Vue from '@vitejs/plugin-vue';
import autoprefixer from 'autoprefixer';
import tailwindcss from 'tailwindcss';

const appDir = path.dirname(fileURLToPath(import.meta.url));
const tailwindConfigPath = path.join(appDir, 'tailwind.config.js');
const srcDir = fileURLToPath(new URL('./src', import.meta.url));

/** Shipped with feedback submissions so reports can be tied to a release. */
const APP_VERSION = (
  JSON.parse(readFileSync(path.join(appDir, 'package.json'), 'utf8')) as { version: string }
).version;

/** Fake Clerk pk_test used only when VITE_PRERENDER=1 and the real key is unset. Never used by `vp dev`. */
const PRERENDER_CLERK_PLACEHOLDER = 'pk_test_prerender-placeholder-not-a-real-key';

function clerkKeyDefine(mode: string): Record<string, string> {
  const env = loadEnv(mode, appDir, 'VITE_');
  const key = env.VITE_CLERK_PUBLISHABLE_KEY || process.env.VITE_CLERK_PUBLISHABLE_KEY;
  if (key) {
    return {};
  }
  if (process.env.VITE_PRERENDER === '1') {
    console.warn(
      '[prerender] VITE_CLERK_PUBLISHABLE_KEY is empty; inlining pk_test placeholder so registerPlugins does not throw. Set a real key for runtime deploys.',
    );
    return {
      'import.meta.env.VITE_CLERK_PUBLISHABLE_KEY': JSON.stringify(PRERENDER_CLERK_PLACEHOLDER),
    };
  }
  return {};
}

function marketingPrerenderPlugin(): Plugin {
  return {
    name: 'marketing-prerender',
    apply: 'build',
    async closeBundle() {
      if (process.env.VITE_SKIP_PRERENDER === '1') {
        return;
      }
      const { execFile } = await import('node:child_process');
      await new Promise<void>((resolve, reject) => {
        const child = execFile(
          'bun',
          [path.join(appDir, 'scripts/prerender.mjs')],
          { cwd: appDir },
          (error, stdout, stderr) => {
            if (stdout) console.warn(stdout);
            if (stderr) console.error(stderr);
            if (error) reject(error);
            else resolve();
          },
        );
        child.stdout?.pipe(process.stdout);
        child.stderr?.pipe(process.stderr);
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  css: {
    postcss: {
      plugins: [tailwindcss({ config: tailwindConfigPath }), autoprefixer()],
    },
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    include: [
      'src/**/*.{test,spec}.{ts,tsx}',
      'e2e/support/**/*.test.ts',
      'scripts/**/*.test.mjs',
      'tailwind.config.test.ts',
    ],
    setupFiles: ['src/test/setup.ts'],
    // Mirrors the root config so tests pass without a local .env (e.g. in CI).
    env: {
      VITE_TELEMETRYDECK_APP_ID: 'vitest-test-app-id',
      VITE_CLOUDINARY_BASE_URL: 'https://res.cloudinary.com/test/image/upload',
    },
    // Node 25+ ships an experimental global localStorage that throws without --localstorage-file
    // and shadows happy-dom's implementation; disable it in test workers (mirrors the root config).
    execArgv: ['--no-experimental-webstorage'],
    coverage: {
      provider: 'istanbul',
      reporter: ['text', 'json-summary', 'html'],
      include: ['src/**/*.{ts,vue}'],
      exclude: [
        'src/**/*.{test,spec}.ts',
        'src/**/*.d.ts',
        'src/main.ts',
        'src/App.vue',
        'src/test/**',
        'src/plugins/**',
        'src/components/icons/**',
        'src/types/**',
        'src/auto-imports.d.ts',
      ],
      thresholds: {
        lines: 90,
        functions: 90,
        statements: 90,
        branches: 90,
      },
    },
  },
  build: {
    minify: 'terser', // Use terser for better minification
    cssCodeSplit: false, // Prevent splitting CSS to reduce overhead
    sourcemap: false, // Disable source maps
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
    cssMinify: true, // Enable CSS minification
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/vue/') ||
            id.includes('node_modules/vue-router') ||
            id.includes('node_modules/pinia')
          ) {
            return 'vue-vendor';
          }
        },
        // Optimize chunk names
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: 'assets/[ext]/[name]-[hash].[ext]',
      },
    },
  },
  plugins: [
    AutoImport({
      imports: [
        'vue',
        {
          'vue-router/auto': ['useRoute', 'useRouter'],
        },
      ],
      dts: 'src/auto-imports.d.ts',
      eslintrc: {
        enabled: true,
      },
      vueTemplate: true,
    }),
    Components({
      dts: 'src/components.d.ts',
    }),
    Vue(),
    marketingPrerenderPlugin(),
  ],
  define: {
    'process.env': {},
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    ...clerkKeyDefine(mode),
  },
  resolve: {
    alias: {
      '@': srcDir,
    },
    extensions: ['.js', '.json', '.jsx', '.mjs', '.ts', '.tsx', '.vue'],
  },
  server: {
    port: Number(process.env.PORT) || 3005,
    strictPort: Boolean(process.env.PORT),
  },
  preview: {
    port: Number(process.env.PORT) || 3005,
    strictPort: Boolean(process.env.PORT),
  },
}));
