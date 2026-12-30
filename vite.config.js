import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// SpotVibe TRANSCENDENCE — pure frontend build. The /api/search endpoint is an
// optional same-origin fallback proxy used only when the browser cannot reach
// Apple's public iTunes Search API directly (CORS / offline network).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 1500,
  },
});
