import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const rawApiBase = (process.env.VITE_API_BASE_URL || '').trim();
if (/^https?:\/\/(localhost|127\.0\.0\.1):5000(\/|$)/i.test(rawApiBase)) {
  process.env.VITE_API_BASE_URL = '/api';
}
if ((process.env.VITE_SUPABASE_URL || '').includes('YOUR-PROJECT')) {
  process.env.VITE_SUPABASE_URL = '';
}
if ((process.env.VITE_SUPABASE_ANON_KEY || '').startsWith('your-')) {
  process.env.VITE_SUPABASE_ANON_KEY = '';
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    hmr: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
  },
});
