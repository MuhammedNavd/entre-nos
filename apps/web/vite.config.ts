import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// One origin in development and in production: Vite proxies the API and the
// socket to the .NET server. No CORS in the happy path, no mixed code paths.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    host: '127.0.0.1',
    proxy: {
      '/api': { target: 'http://127.0.0.1:5180', changeOrigin: true },
      '/ws': { target: 'ws://127.0.0.1:5180', ws: true },
    },
  },
  build: { target: 'es2022', sourcemap: false },
});
