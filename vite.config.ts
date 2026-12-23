import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Packages whose code ends up in the build. Their licences require shipping the notice. */
const BUNDLED = ['leaflet', 'maplibre-gl', 'workbox-window', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies', 'vite-plugin-pwa', 'vite'];

function licenses(): Plugin {
  return {
    name: 'licenses',
    apply: 'build',
    generateBundle() {
      const source = BUNDLED.map((name) => {
        const dir = `node_modules/${name}`;
        const file = readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
        if (!file) throw new Error(`No licence file found for ${name}`);
        let text = readFileSync(`${dir}/${file}`, 'utf8');
        // Vite's file continues with its own bundled build tools, which we don't ship.
        if (name === 'vite') text = text.split(/^# Licenses of bundled dependencies/m)[0];
        return `${name}\n${'='.repeat(name.length)}\n\n${text.trim()}\n`;
      }).join('\n\n');
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source });
    },
  };
}

export default defineConfig({
  // Relative URLs, so the build works from any folder on any static host.
  base: './',
  plugins: [
    licenses(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        id: './',
        name: 'DotMyMap',
        short_name: 'DotMyMap',
        description: 'Photograph a map and see your live position on it.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f6f5f1',
        theme_color: '#25633b',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Only the app itself. OpenStreetMap tiles must not be precached or bulk-downloaded,
        // so there is deliberately no runtime caching rule for them.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,txt}'],
      },
    }),
  ],
});
