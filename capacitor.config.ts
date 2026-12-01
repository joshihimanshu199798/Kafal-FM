import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.joshihimanshu199798.kafalfm',
  appName: 'Kafal FM',
  webDir: 'dist',
  server: {
    // Serving via https://localhost inside Android WebView ensures full YouTube
    // embed referrerPolicy="strict-origin-when-cross-origin" compatibility,
    // localStorage persistence across restarts, and zero mixed-content blocks.
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      'www.youtube.com',
      'youtube.com',
      'm.youtube.com',
      'youtu.be',
      'i.ytimg.com',
      '*.googlevideo.com',
    ],
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#0D1318',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
