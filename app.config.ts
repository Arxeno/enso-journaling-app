import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Release builds are made with ENSO_RELEASE=1 (see scripts/build-release.ps1).
 * They must not be able to reach the network at all, so INTERNET is removed
 * from the merged manifest. Debug builds keep it because they load JS from Metro.
 */
const isRelease = process.env.ENSO_RELEASE === '1';

/** Permissions Ensō never needs, in any build. Libraries sometimes add them. */
const neverNeeded = [
  'android.permission.RECORD_AUDIO',
  'android.permission.CAMERA',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.READ_MEDIA_IMAGES',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_AUDIO',
];

/** Removed only from release builds: the dev tooling uses them. */
const releaseOnlyBlocked = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.SYSTEM_ALERT_WINDOW',
];

/**
 * Dev builds install as a separate app ("Ensō dev", app.enso.journal.dev) with
 * its own database, so testing on the phone never touches the real journal and
 * the release APK installs without uninstalling anything first.
 */
const appName = isRelease ? 'Ensō' : 'Ensō dev';
const androidPackage = isRelease ? 'app.enso.journal' : 'app.enso.journal.dev';

const font = (file: string) => `./assets/fonts/${file}.ttf`;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: appName,
  slug: 'enso',
  version: '1.0.0',
  scheme: isRelease ? 'enso' : 'enso-dev',
  platforms: ['android'],
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  backgroundColor: '#F4F1EA',
  android: {
    package: androidPackage,
    versionCode: 1,
    allowBackup: false,
    blockedPermissions: isRelease ? [...neverNeeded, ...releaseOnlyBlocked] : neverNeeded,
    softwareKeyboardLayoutMode: 'resize',
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: '#F4F1EA',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
  },
  // Read by src/lock/useScreenGuard.ts: only a dev build may allow screenshots.
  extra: { devBuild: !isRelease },
  plugins: [
    ['expo-router', { root: 'src/app' }],
    // Ours are stricter (plugins/withEnsoAndroid.js); its own would replace them.
    ['expo-secure-store', { configureAndroidBackup: false }],
    ['expo-sqlite', { enableFTS: true, useSQLCipher: false }],
    [
      'expo-font',
      {
        android: {
          fonts: [
            {
              fontFamily: 'Newsreader',
              fontDefinitions: [
                { path: font('newsreader_regular'), weight: 400 },
                { path: font('newsreader_italic'), weight: 400, style: 'italic' },
                { path: font('newsreader_semibold'), weight: 600 },
                { path: font('newsreader_semibold_italic'), weight: 600, style: 'italic' },
              ],
            },
            {
              fontFamily: 'Inter',
              fontDefinitions: [
                { path: font('inter_regular'), weight: 400 },
                { path: font('inter_medium'), weight: 500 },
              ],
            },
          ],
        },
      },
    ],
    ['./plugins/withEnsoAndroid', { alwaysSecure: isRelease }],
  ],
  experiments: {
    typedRoutes: true,
  },
});
