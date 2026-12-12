import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

// `vite build`            -> dist/ (hosted PWA)
// `vite build --mode single` -> dist-single/index.html (one portable file, maps inlined)
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    base: './',
    define: { __SINGLE__: JSON.stringify(single), __VERSION__: JSON.stringify(pkg.version) },
    plugins: [
      preact(),
      single
        ? viteSingleFile()
        : VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icon.svg'],
            manifest: {
              name: "Kotarak's Anduril EEPROM Editor",
              short_name: 'Anduril EEPROM',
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
            workbox: { globPatterns: ['**/*.{js,css,html,svg,png,json}'],
                       maximumFileSizeToCacheInBytes: 4 * 1024 * 1024 },
          }),
    ],
    build: single
      ? { outDir: 'dist-single', assetsInlineLimit: 100000000 }
      : { outDir: 'dist' },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
