/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const sharedDir = fileURLToPath(new URL('../packages/shared/src', import.meta.url));
const brandDir = fileURLToPath(new URL('../packages/brand/src', import.meta.url));
const trainingDir = fileURLToPath(new URL('../packages/training/src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  // La marca y el entrenamiento son comunes con FitCore; React y Capacitor se toman siempre de esta app.
  publicDir: fileURLToPath(new URL('../packages/brand/public', import.meta.url)),
  resolve: {
    alias: { '@fitcore/shared': sharedDir, '@fitcore/brand': brandDir, '@fitcore/training': trainingDir },
    dedupe: ['react', 'react-dom', '@capacitor/app', '@capacitor/core'],
  },
  server: { fs: { allow: ['..'] } },
  // Pruebas de la app y de lo común que usa (dominio de entrenamiento).
  test: { include: ['src/**/*.test.ts', '../packages/*/src/**/*.test.ts'] },
});
