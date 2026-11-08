import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// `base: './'` so the built index.html loads its assets over file:// inside Electron.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // shadcn-style imports: '@/components/ui/…'
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: { environment: 'node' },
});
