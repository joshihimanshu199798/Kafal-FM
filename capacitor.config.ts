import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'in.kafalfm.app',
  appName: 'Kafal FM',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
