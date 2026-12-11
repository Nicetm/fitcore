import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fitcore.app',
  appName: 'FitCore',
  webDir: 'dist',
  backgroundColor: '#080808',
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
    /** Con la app abierta el aviso del trainer también se muestra y suena (por defecto Android lo oculta). */
    PushNotifications: {
      presentationOptions: ['sound', 'alert', 'list'],
    },
  },
};

export default config;
