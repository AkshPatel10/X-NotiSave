export const APP_META = {
  name: 'X NotiSave',
  tagline: 'Private encrypted offline notification archive',
  version: '1.0.0',
  phaseLabel: 'v1.0.0 • Offline Encrypted Archive',
  androidPackage: 'com.xnotisave.app',
  author: 'Aksh Patel',
  githubUrl: 'https://github.com/akshpatel10',
  privacyGuarantees: [
    'SQLCipher AES-256 encrypted local Room database',
    'Master key wrapped in hardware-backed Android Keystore',
    'Zero INTERNET permission in release Android manifest',
    'Zero analytics, Firebase, cloud sync, or external AI calls',
  ],
} as const;
