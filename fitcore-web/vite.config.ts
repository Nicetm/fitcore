import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const sharedDir = fileURLToPath(new URL('../packages/shared/src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@fitcore/shared': sharedDir } },
  server: { port: 5174, fs: { allow: ['..'] } },
});
