import { defineConfig } from 'vite-plus';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        xfwd: true,
      },
      '/mcp': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        xfwd: true,
      },
      '/.well-known': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        xfwd: true,
      },
      '/healthz': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        xfwd: true,
      },
      // Proxy local mock-oauth2-server so browser login stays on :5173 (works cleanly under WSL2/remote port forwarding)
      '/default': {
        target: 'http://localhost:8080',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
