import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const sharedDir = fileURLToPath(new URL('../packages/shared/src', import.meta.url));
const brandDir = fileURLToPath(new URL('../packages/brand/src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  // La marca (fondo, logo, íconos) es común con FitCoach; React se toma siempre de esta app.
  publicDir: fileURLToPath(new URL('../packages/brand/public', import.meta.url)),
  resolve: { alias: { '@fitcore/shared': sharedDir, '@fitcore/brand': brandDir }, dedupe: ['react', 'react-dom'] },
  server: { fs: { allow: ['..'] } },
});
