import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'path';

const src = path.resolve(__dirname, './src');
const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, './package.json'), 'utf-8')) as { version?: string };
const appVersion = pkg.version || '2.0.2';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname, '');
  const apiUrl = mode === 'test' ? '' : (env.VITE_API_URL || process.env.VITE_API_URL || '');
  return {
    base: './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': src,
      '@components': path.resolve(src, './components'),
      '@hooks': path.resolve(src, './hooks'),
      '@lib': path.resolve(src, './lib'),
      '@pages': path.resolve(src, './pages'),
      '@design': path.resolve(src, './design'),
      '@routes': path.resolve(src, './routes'),
    },
  },
  build: {
    target: 'es2020',
    minify: 'esbuild',
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          query: ['@tanstack/react-query'],
          forms: ['react-hook-form', '@hookform/resolvers', 'zod'],
          ui: ['lucide-react', 'clsx', 'tailwind-merge', 'class-variance-authority'],
          charts: ['recharts'],
          three: ['three'],
          utils: ['date-fns', 'sonner'],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || `http://127.0.0.1:${process.env.PORT || 8000}`,
        changeOrigin: true,
      },
    },
  },
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
      __APP_VERSION__: JSON.stringify(appVersion),
    },
  };
});
