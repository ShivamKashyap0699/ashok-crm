import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  server: {
    port: 5115,
    host: true,         // listen on 0.0.0.0 so reverse proxy can reach it
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/api': 'http://localhost:5112',
      '/socket.io': {
        target: 'http://localhost:5112',
        ws: true,
      },
      '/uploads': 'http://localhost:5112',
    },
  },

  build: {
    chunkSizeWarningLimit: 2000,  // xlsx adds ~800 KB
  },

  optimizeDeps: {
    include: ['xlsx'],  // pre-bundle xlsx so Vite doesn't hit size limits at runtime
  },
})
