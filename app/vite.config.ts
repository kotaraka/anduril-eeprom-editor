import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import pkg from './package.json';

// short commit of this build, shown after the version on the start screen
let build = '';
try { build = execSync('git rev-parse --short HEAD').toString().trim(); } catch { /* not a git checkout */ }
// the commit's time (ISO 8601 with its offset), for the About box
let buildTime = '';
try { buildTime = execSync('git log -1 --format=%cI').toString().trim(); } catch { /* not a git checkout */ }

// the bundled <anduril-light> widget; WIDGET_DEV points at a development build
// with the widget's fake lights, for local tests only
const widget = process.env.WIDGET_DEV
  || fileURLToPath(new URL('./src/vendor/anduril-light/anduril-light.js', import.meta.url));

// `vite build`            -> dist/ (hosted PWA)
// `vite build --mode single` -> dist-single/index.html (one portable file, maps inlined)
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    resolve: { alias: { '@anduril-light': widget } },
    define: { __SINGLE__: JSON.stringify(single), __VERSION__: JSON.stringify(pkg.version), __BUILD__: JSON.stringify(build), __BUILD_TIME__: JSON.stringify(buildTime),
      // test builds only: where to read the Loneoceans mirror before it is on the live site
      __LO_MIRROR__: JSON.stringify(process.env.LO_MIRROR ?? '') },
    plugins: [
      preact(),
      // visit counter (GoatCounter, no cookies): hosted site only, never the portable file
      ...(single ? [] : [{
        name: 'goatcounter',
        transformIndexHtml: () => [{
          tag: 'script',
          attrs: { 'data-goatcounter': 'https://kotarak.goatcounter.com/count', async: true, src: '//gc.zgo.at/count.js' },
          injectTo: 'body' as const,
        }],
      }]),
      single
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg'],
            manifest: {
              name: "Kotarak's Anduril Config Reforge",
              short_name: 'Config Reforge',
              description: 'Edit Anduril flashlight settings and save an EEPROM .hex',
              theme_color: '#9A4A06',
              background_color: '#F6F5F2',
              display: 'standalone',
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
              ],
            },
            workbox: {
              globPatterns: ['**/*.{js,css,html,svg,png,json}'],
              // the widget's catalog is large: kept after first use instead of up front
              // the Loneoceans mirror is fetched fresh when the update screen needs it
              globIgnores: ['catalog/**', 'loneoceans/**'],
              maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
              // the offline downloads are added after the build: never answer them with the app's page
              navigateFallbackDenylist: [/\/anduril[-_](eeprom|config)[-_][^/]*\.(html|zip)$/i],
              runtimeCaching: [{
                // the catalog's lists (releases.json, manifests, layouts) change with each catalog update: from the
                // network first, the kept copy only offline. Served stale-first, the first visit after an update
                // showed the old release list (2.2.0: the 2025 firmware missing until a reload).
                urlPattern: ({ url }) => url.pathname.includes('/catalog/') && url.pathname.endsWith('.json'),
                handler: 'NetworkFirst',
                options: { cacheName: 'flasher-catalog', networkTimeoutSeconds: 5, expiration: { maxEntries: 2000 } },
              }, {
                // firmware files never change for a release: the kept copy, refreshed in the background
                urlPattern: ({ url }) => url.pathname.includes('/catalog/'),
                handler: 'StaleWhileRevalidate',
                options: { cacheName: 'flasher-catalog', expiration: { maxEntries: 2000 } },
              }],
            },
          }),
    ],
    build: single
      ? { outDir: 'dist-single', assetsInlineLimit: 100000000 }
      : { outDir: 'dist' },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
