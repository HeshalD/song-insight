import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The gateway sends no CORS headers, so in dev the browser talks to Vite
// and Vite forwards /songs/* to the gateway.
const GATEWAY_URL = 'http://localhost:9090'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    proxy: {
      '/songs': {
        target: GATEWAY_URL,
        changeOrigin: true,
        // Analysis can take up to ~2 minutes on a cold start.
        timeout: 135_000,
        proxyTimeout: 135_000,
      },
    },
  },
  preview: {
    proxy: {
      '/songs': {
        target: GATEWAY_URL,
        changeOrigin: true,
        timeout: 135_000,
        proxyTimeout: 135_000,
      },
    },
  },
})
