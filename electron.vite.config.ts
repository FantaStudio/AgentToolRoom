import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';

const rendererRoot = path.join(__dirname, 'src/renderer');

export default defineConfig({
  main: {
    build: {
      outDir: 'release/app/dist/main',
      externalizeDeps: false,
      rollupOptions: {
        input: {
          main: path.join(__dirname, 'src/main/main.ts'),
          inventory: path.join(__dirname, 'src/inventory/worker.ts'),
        },
        output: { entryFileNames: '[name].js' },
      },
    },
  },
  preload: {
    build: {
      outDir: 'release/app/dist/preload',
      externalizeDeps: false,
      rollupOptions: {
        input: path.join(__dirname, 'src/preload/preload.ts'),
        output: { entryFileNames: 'preload.js', inlineDynamicImports: true },
      },
    },
  },
  renderer: {
    root: rendererRoot,
    base: './',
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': rendererRoot } },
    server: {
      host: '127.0.0.1',
      port: 1212,
      strictPort: true,
      headers: {
        'Content-Security-Policy': [
          "default-src 'none'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data:",
          "font-src 'self'",
          "connect-src 'self' ws://127.0.0.1:1212",
          "base-uri 'none'",
          "frame-ancestors 'none'",
          "form-action 'none'",
        ].join('; '),
      },
    },
    build: {
      outDir: path.join(__dirname, 'release/app/dist/renderer'),
      emptyOutDir: true,
      rollupOptions: {
        input: path.join(rendererRoot, 'index.html'),
      },
    },
  },
});
