// Capacitor configuration for packaging VikkuPlay as a native Android APK/AAB.
// Install @capacitor/core @capacitor/cli @capacitor/android and run:
//   npm run build && npx cap sync android && npx cap open android
const config = {
  appId: 'com.vikkuplay.app',
  appName: 'VikkuPlay',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#0B0D17',
      showSpinner: false
    }
  }
};

export default config;
