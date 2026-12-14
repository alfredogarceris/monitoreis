import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': {
        target: 'https://127.0.0.1:7443',
        secure: false,
        changeOrigin: true,
      },
      '/ws': {
        target: 'wss://127.0.0.1:7443',
        ws: true,
        secure: false,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2019',
    outDir: 'dist',
    emptyOutDir: false,
  },
});
