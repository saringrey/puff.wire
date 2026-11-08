import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));

// One self-contained classic script: React, three.js, styles and fonts are all inlined, so greyWIRE's
// index.html only needs a single extra <script> tag.
export default defineConfig({
  root: here,
  logLevel: 'warn',
  plugins: [react(), tailwindcss()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome120',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
    lib: { entry: 'src/standalone.tsx', formats: ['iife'], name: 'greywireIntroBundle', fileName: () => 'greywire-intro.js' },
  },
});
