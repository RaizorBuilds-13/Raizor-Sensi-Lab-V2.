export interface CapacitorConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: string;
    iosScheme?: string;
  };
  plugins?: {
    SplashScreen?: {
      launchAutoHide?: boolean;
      backgroundColor?: string;
    };
  };
}

const config: CapacitorConfig = {
  appId: 'com.raizorsensilab.app',
  appName: 'RAIZOR SENSI LAB V2',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#070709',
    },
  },
};

export default config;
