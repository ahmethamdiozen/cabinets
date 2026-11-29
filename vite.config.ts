import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff,woff2}'] },
      manifest: {
        name: 'Dolap Hesap',
        short_name: 'Dolap',
        description: 'Dolap parça listesi, kapak ölçüleri ve kesim planı',
        lang: 'tr',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        theme_color: '#23272b',
        background_color: '#f5f6f4',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
  // three.js (3B görünüm) ayrı ve tembel yüklenen parça; ~570 kB beklenen boyut.
  build: { chunkSizeWarningLimit: 650 },
  test: {
    environment: 'node',
  },
})
