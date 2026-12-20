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
    /** Recordatorios de entrenamiento y agua: la mancuerna de FitCore en naranjo, como los avisos de FitCore. */
    LocalNotifications: {
      smallIcon: 'ic_stat_fitcore',
      iconColor: '#FF7900',
    },
    /** Respaldo opcional: entrar con Google de forma nativa (Firebase Authentication). */
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
  },
};

export default config;
