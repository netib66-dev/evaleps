import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // Application installable (PWA) : icône sur l'écran d'accueil, plein écran, fonctionnement hors connexion.
    VitePWA({
      // « prompt » : la nouvelle version attend que l'utilisateur clique sur « Mettre à jour ».
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon-v3.png', 'apple-touch-icon-v3.png'],
      manifest: {
        name: 'ÉvalEPS – Évaluations en EPS',
        short_name: 'ÉvalEPS',
        description: 'Préparer, conduire et exploiter les évaluations en EPS.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f4f6f9',
        theme_color: '#16324f',
        icons: [
          { src: 'icone-192-v3.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512-v3.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-maskable-512-v3.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,webp,svg,ico,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
  base: './',
  test: { include: ['lib/tests/**/*.test.js'] },
});
