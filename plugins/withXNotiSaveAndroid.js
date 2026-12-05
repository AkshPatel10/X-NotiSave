const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
} = require('expo/config-plugins');

const STRIPPED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.SYSTEM_ALERT_WINDOW',
];

const RELEASE_SIGNING_SNIPPET = `
        release {
            def propsFile = rootProject.file('keystore.properties')
            def ksProps = new Properties()
            if (propsFile.exists()) {
                propsFile.withInputStream { ksProps.load(it) }
            }
            def ksPath = ksProps.getProperty('storeFile') ?: System.getenv('XNOTISAVE_KEYSTORE_PATH')
            def ksPassword = ksProps.getProperty('storePassword') ?: System.getenv('XNOTISAVE_KEYSTORE_PASSWORD')
            def ksAlias = ksProps.getProperty('keyAlias') ?: System.getenv('XNOTISAVE_KEY_ALIAS')
            def ksKeyPassword = ksProps.getProperty('keyPassword') ?: System.getenv('XNOTISAVE_KEY_PASSWORD')
            if (ksPath && ksPassword && ksAlias && ksKeyPassword) {
                storeFile file(ksPath)
                storePassword ksPassword
                keyAlias ksAlias
                keyPassword ksKeyPassword
            }
        }`;

/**
 * Configures Android manifest privacy, minimal permissions, and release signing:
 * 1. Strips unnecessary/network permissions from main AndroidManifest.xml.
 * 2. Disables Android Auto Backup (android:allowBackup="false").
 * 3. Enforces removal of network/storage/overlay permissions in release builds.
 * 4. Configures release signing from android/keystore.properties or XNOTISAVE_* env vars.
 */
function withXNotiSaveAndroid(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;

    if (Array.isArray(manifest['uses-permission'])) {
      manifest['uses-permission'] = manifest['uses-permission'].filter(
        (perm) => !STRIPPED_PERMISSIONS.includes(perm?.$?.['android:name']),
      );
    }

    if (Array.isArray(manifest.application) && manifest.application[0]?.$) {
      manifest.application[0].$['android:allowBackup'] = 'false';
    }

    return modConfig;
  });

  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (!contents.includes('XNOTISAVE_KEYSTORE_PATH')) {
      contents = contents.replace(
        /(signingConfigs\s*\{\s*\n\s*debug\s*\{[\s\S]*?\n\s*\})/,
        `$1${RELEASE_SIGNING_SNIPPET}`,
      );
      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        `$1signingConfig (signingConfigs.findByName('release')?.storeFile != null ? signingConfigs.release : signingConfigs.debug)`,
      );
      modConfig.modResults.contents = contents;
    }

    return modConfig;
  });

  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const appSrcDir = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'src');

      const releaseDir = path.join(appSrcDir, 'release');
      fs.mkdirSync(releaseDir, { recursive: true });
      const releaseManifestPath = path.join(releaseDir, 'AndroidManifest.xml');
      const releaseRemovals = STRIPPED_PERMISSIONS.map(
        (perm) => `    <uses-permission android:name="${perm}" tools:node="remove" />`,
      ).join('\n');
      const releaseManifest = `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
${releaseRemovals}
</manifest>
`;
      fs.writeFileSync(releaseManifestPath, releaseManifest, 'utf8');

      const debugManifestPath = path.join(appSrcDir, 'debug', 'AndroidManifest.xml');
      if (fs.existsSync(debugManifestPath)) {
        let debugManifest = fs.readFileSync(debugManifestPath, 'utf8');
        if (!debugManifest.includes('android.permission.INTERNET')) {
          debugManifest = debugManifest.replace(
            '<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/>',
            '<!-- Debug-only: required for Metro dev server over localhost/adb reverse -->\n    <uses-permission android:name="android.permission.INTERNET"/>\n    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/>',
          );
          fs.writeFileSync(debugManifestPath, debugManifest, 'utf8');
        }
      }

      return modConfig;
    },
  ]);

  return config;
}

module.exports = withXNotiSaveAndroid;
