# X NotiSave

**Privacy-first, 100% offline, encrypted Android notification archiving app.**

X NotiSave captures and preserves notifications across all installed applications on an Android device using a native Kotlin `NotificationListenerService` and an AES-256 SQLCipher-encrypted Room SQLite database with keys wrapped in Android Keystore — without cloud sync, analytics, or internet permissions.

---

## Features

- **Universal Background Capture**: Intercepts `POSTED`, `UPDATED`, and `REMOVED` notification events via `NotificationListenerService` even when the UI is closed, with `BOOT_COMPLETED` / `MY_PACKAGE_REPLACED` rebind handling.
- **Rich Extraction**: Preserves title, text, big text, text lines, subtext, summary, conversation title, `MessagingStyle` messages, sender, category, channel ID, group key, silent/ongoing/clearable/group-summary flags, and accurate Android removal reasons.
- **Encrypted Local Storage**: Room SQLite (`version = 2`) backed by SQLCipher AES-256 (`SupportOpenHelperFactory`), with a 256-bit `SecureRandom` key wrapped by `AndroidKeyStore` (`AES/GCM/NoPadding`). Includes non-destructive `MIGRATION_1_2` and safe plaintext-to-encrypted migration.
- **Search & Archive**: Date-grouped paginated archive (`SectionList`), global search (title, body, sender, conversation title, app), filters (app, preset/custom date range, event type), and newest/oldest sorting.
- **Application Management**: Lists installed and monitored apps with real icons, inclusion/exclusion controls (preserving existing records), per-app preview masking, and per-app record deletion.
- **Privacy & Retention**: Biometric / device-credential archive lock (`BiometricPrompt`), optional UI OTP masking, global preview hiding, explicit permanent record redaction, and `WorkManager` automatic retention (`Never`, `7`, `30`, `90`, `180` days).
- **Storage & JSON Backup / Restore**: Encrypted database footprint metrics, confirmed cleanup actions, portable or password-encrypted JSON backups (`formatVersion: 1`, `PBKDF2WithHmacSHA256` + `AES/GCM/NoPadding`) via Android Storage Access Framework and Share Sheet, and duplicate-safe Merge / Replace import inside Room transactions.
- **Offline Privacy**: Release Android manifest removes `INTERNET`, `ACCESS_NETWORK_STATE`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, and `SYSTEM_ALERT_WINDOW`, and disables Android Auto Backup (`android:allowBackup="false"`).

---

## Tech Stack

- **UI & Navigation**: React Native (`0.88.1`), Expo SDK 58 (`~58.1.1`), TypeScript (`strict: true`), Expo Router
- **Native Android**: Kotlin (`NotificationListenerService`, `PackageManager`, `BiometricPrompt`, `WorkManager`, Storage Access Framework)
- **Persistence & Crypto**: Android Room (`2.8.4`), SQLCipher (`4.6.1`), `AndroidKeyStore`, `PBKDF2WithHmacSHA256` + `AES/GCM/NoPadding`
- **Bridge**: Expo Modules API (`modules/notification-bridge/`)

---

## Project Structure

```text
XNotiSave/
  src/
    app/                  # Expo Router screens ((tabs)/, onboarding, apps, privacy, storage, backup)
    components/           # Reusable UI components & modals
    constants/            # App metadata
    hooks/                # Archive, permissions, app icons, theme, privacy hooks
    services/             # Native bridge service wrappers
    theme/                # Light & Dark tokens and ThemeProvider
    types/                # Strict TypeScript domain models
    utils/                # Date, redaction, formatting helpers
  modules/
    notification-bridge/  # Expo Module, Kotlin NotificationListenerService, Room DB, SQLCipher, Backup
  plugins/                # Expo config plugin for offline Android manifest & release signing
  docs/                   # Native architecture notes
```

---

## Build & Run

> **Note:** X NotiSave requires a custom Android development or release build (Expo Go does not include `NotificationListenerService` or custom Kotlin modules).

```bash
# Install dependencies
npm install

# TypeScript & ESLint verification
npx tsc --noEmit
npx eslint .

# Generate native Android project via Expo Continuous Native Generation
npx expo prebuild --platform android --clean

# Run Kotlin unit tests
cd android
ANDROID_HOME=~/Library/Android/sdk ./gradlew :xnotisave-notification-bridge:testDebugUnitTest

# Build release APK
ANDROID_HOME=~/Library/Android/sdk ./gradlew :app:assembleRelease
```

### Release Signing (Never Commit Keys)
Create a gitignored `android/keystore.properties` (or pass `XNOTISAVE_KEYSTORE_PATH`, `XNOTISAVE_KEYSTORE_PASSWORD`, `XNOTISAVE_KEY_ALIAS`, `XNOTISAVE_KEY_PASSWORD`):

```properties
storeFile=/absolute/path/to/release.keystore
storePassword=YOUR_STORE_PASSWORD
keyAlias=YOUR_KEY_ALIAS
keyPassword=YOUR_KEY_PASSWORD
```

### EAS Build
```bash
npx eas-cli@latest build --profile preview --platform android
# or production APK:
npx eas-cli@latest build --profile production --platform android
```

---

## Documentation
- [Native Android Architecture](./docs/NATIVE_ARCHITECTURE.md)
- [Notification Bridge Module](./modules/notification-bridge/README.md)

---

## Author
Created by **Aksh Patel** — [github.com/akshpatel10](https://github.com/akshpatel10)
