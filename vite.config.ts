import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, '');
  const sarprasUrl = (env.SARPRAS_URL || 'https://sarpras.mahardika.ac.id/api/v1').replace(/\/+$/, '');
  const sarprasApiKey = (env.SARPRAS_API_KEY || '').trim();
  const isSarprasKeyReady =
    sarprasApiKey.length > 0 && sarprasApiKey !== 'sarpras_isi_kunci_anda_di_sini';

  const sarprasGuardPlugin: Plugin = {
    name: 'sarpras-dev-proxy-guard',
    configureServer(server) {
      server.middlewares.use('/api/sarpras', (req, res, next) => {
        if (req.method && req.method.toUpperCase() !== 'GET') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ message: 'API Sarpras hanya mendukung metode GET.' }));
          return;
        }
        if (!isSarprasKeyReady) {
          res.statusCode = 503;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              message:
                'SARPRAS_API_KEY belum diisi di file .env. Isi kunci API lalu restart server dev.',
            })
          );
          return;
        }
        next();
      });
    },
  };

  return {
    plugins: [
      sarprasGuardPlugin,
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'EMCY - Monitoring dan Maintenance Sarana Prasarana Kampus',
          short_name: 'EMCY',
          description: 'Aplikasi Monitoring dan Maintenance Sarana Prasarana Kampus',
          theme_color: '#1e3a8a',
          background_color: '#1e3a8a',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': projectRoot,
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      proxy: {
        '/api/sarpras': {
          target: sarprasUrl,
          changeOrigin: true,
          rewrite: reqPath => reqPath.replace(/^\/api\/sarpras/, ''),
          headers: isSarprasKeyReady
            ? {
                Authorization: `Bearer ${sarprasApiKey}`,
                Accept: 'application/json',
              }
            : {
                Accept: 'application/json',
              },
        },
      },
    },
  };
});
