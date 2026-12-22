import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative URLs, so the build works from any folder on any static host.
  base: './',
  plugins: [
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
        globPatterns: ['**/*.{js,css,html,svg,png}'],
      },
    }),
  ],
});
