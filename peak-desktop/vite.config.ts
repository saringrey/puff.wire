import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// `base: './'` so the built index.html loads its assets over file:// inside Electron.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  test: {
    environment: 'node',
    // Stale pre-rewrite suites; their modules are no longer imported by the app.
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/dist-electron/**',
      'src/lighting/musicVisuals.test.ts',
      'src/lighting/show.test.ts',
      'src/services/puffcoLights.test.ts',
      'src/services/themeEngine.test.ts',
    ],
  },
});
