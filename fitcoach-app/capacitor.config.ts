import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fitcore.coach',
  appName: 'FitCoach',
  webDir: 'dist',
  backgroundColor: '#1f1f1f',
  plugins: {
    // Igual que FitCore: íconos de la barra de estado claros sobre el fondo oscuro.
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
  },
};

export default config;
