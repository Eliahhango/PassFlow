import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'https://passflow-api-production.up.railway.app',
        changeOrigin: true,
      },
      '/health': {
        target: 'https://passflow-api-production.up.railway.app',
        changeOrigin: true,
      },
    },
  },
});
