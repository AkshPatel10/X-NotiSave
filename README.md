<div align="center">
  <img src="./assets/images/icon.png" alt="X NotiSave Logo" width="96" height="96" />
  <h1>X NotiSave</h1>
  <p><strong>Privacy-first, 100% offline, SQLCipher-encrypted Android notification archive.</strong></p>
  <p>Built with React Native, Expo SDK 58, TypeScript, Kotlin <code>NotificationListenerService</code>, Android Room, and Android Keystore.</p>
</div>

---

## Overview

**X NotiSave** captures and locally preserves notifications from all installed applications on your Android device — messaging, email, banking, payments, shopping, delivery, and system alerts — so your personal notification history remains searchable and inspectable even after notifications are dismissed, cleared, or cancelled by source apps.

Unlike cloud-synced notification loggers, X NotiSave enforces **strict offline privacy**:
- **Zero `INTERNET` permission** in the release Android manifest
- **Zero analytics, Firebase, telemetry, or remote API calls**
- **Zero AI processing** of notification contents
- **Hardware-backed encryption** using `AndroidKeyStore` + SQLCipher AES-256

---

## Architecture

```text
Android Notification System
        │
        ▼
XNotiSaveListenerService (Kotlin NotificationListenerService)
        │
        ▼
NotificationDataExtractor (Defensive extras, MessagingStyle, group & silent flags)
        │
        ▼
NotificationEventProcessor (Single-thread executor, SHA-256 deduplication, Room TX)
        │
        ▼
XNotiSaveDatabase (Room v2 + SQLCipher AES-256 + Android Keystore master key)
        │
        ▼
NotificationBridgeModule (Expo Modules API + BiometricPrompt + WorkManager + SAF)
        │
        ▼
React Native TypeScript UI (Dashboard, History, Details, Apps, Privacy, Storage, Backup)
```

---

## Key Features

### 1. Universal Native Capture (`NotificationListenerService`)
- Intercepts notifications across all installed apps automatically (all apps included by default).
- Captures `POSTED`, `UPDATED`, and `REMOVED` lifecycle events independently of whether the React Native UI is open, backgrounded, or killed. Updates modify the active record in place without creating duplicate entries while storing before/after text snapshots when content changes.
- Extracts `title`, `text`, `bigText`, `textLines`, `subText`, `summaryText`, `conversationTitle`, `MessagingStyle` messages, sender, category, channel ID, group key, ongoing/clearable/silent/group-summary flags, and accurate Android removal reasons (`USER_DISMISSED`, `USER_CLICKED`, `CANCELLED_BY_APP`, `TIMED_OUT`, etc.).
- `BootAndUpdateReceiver` requests `NotificationListenerService.requestRebind` on device boot (`BOOT_COMPLETED`) and app updates (`MY_PACKAGE_REPLACED`).

### 2. Encrypted Room SQLite Persistence (`version = 2`)
- Four structured, indexed Room entities:
  - `notification_records` — current state, extracted text, metadata, flags, `contentHash`, `isPermanentlyRedacted`
  - `notification_events` — immutable `POSTED` / `UPDATED` / `REMOVED` timeline per record with removal reasons and edit snapshots
  - `notification_messages` — extracted `MessagingStyle` message items
  - `monitored_apps` — app metadata, `isExcluded`, and `redactPreviews`
- Encrypted via **SQLCipher (`net.zetetic:sqlcipher-android`)** using a 256-bit `SecureRandom` key wrapped with `AndroidKeyStore` (`AES/GCM/NoPadding`) and stored in private `filesDir`.
- Includes non-destructive `MIGRATION_1_2` and automatic plaintext-to-SQLCipher migration via `sqlcipher_export` (preserving existing records and never silently deleting the database on key errors).

### 3. Search, Filtering & Inspection
- Dual History views backed by paginated SQLite queries (`30` records per page): chronological timeline (`Today`, `Yesterday`, formatted dates) and app-grouped dropdown sections.
- Global search across `title`, `text`, `bigText`, `textLines`, `sender`, `conversationTitle`, `appName`, and `packageName`.
- Collapsible filter panel by application, preset/custom date range (`Today`, `Yesterday`, `Last 7 Days`, `Last 30 Days`, `Custom YYYY-MM-DD`), event type (`POSTED`, `UPDATED`, `REMOVED`), and sort order (`Newest` / `Oldest`).
- Detailed notification modal with metadata, `MessagingStyle` thread, per-record event timeline (`CHANGED` count, initially received text, and `Before`/`After` edit diffs), UI OTP reveal, custom themed confirmation dialogs, explicit **Permanently Redact Record** (scrubbing record, messages, and event snapshots), and single-record delete.

### 4. Privacy, App Controls & Retention
- **Biometric / Device Credential Lock**: Protects archive access on launch and background resume via `BiometricPrompt`.
- **Sensitive Content Controls**: Optional UI OTP masking and global or per-app preview hiding (without altering original encrypted records unless permanently redacted).
- **Application Management**: Lists installed launcher apps + monitored apps with real icons, inclusion/exclusion toggles (preserving existing history), per-app preview masking, and per-app record deletion.
- **Automatic Retention**: `WorkManager` periodic cleanup (`Never`, `7`, `30`, `90`, `180` days) that skips active and ongoing notifications.

### 5. Storage Management & JSON Backup / Restore
- Displays encrypted database size, record/event/message/app counts, oldest record timestamp, and free device storage (`StatFs`).
- Confirmed cleanup actions (by app, older than 7/30 days, clear entire archive).
- **JSON Backup & Restore (`formatVersion: 1`)**:
  - Export all or selected apps/date ranges via Android Storage Access Framework (`ACTION_CREATE_DOCUMENT`) or Share Sheet (`FileProvider`).
  - Optional password-encrypted export (`PBKDF2WithHmacSHA256`, `120,000` iterations + `AES/GCM/NoPadding`).
  - Validates schema & `formatVersion`, shows import duplicate/new preview, preserves monitored app rules (`isExcluded` & `redactPreviews`), and executes **Merge** (never overwrites existing records) or **Replace** inside a Room transaction.

---

## Android Permissions (Release APK)

Verified via `aapt2 dump permissions` on `app-release.apk`:
- `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE` (on `XNotiSaveListenerService`)
- `android.permission.RECEIVE_BOOT_COMPLETED` (listener rebind & retention scheduling after reboot)
- `android.permission.USE_BIOMETRIC` / `USE_FINGERPRINT` (optional archive lock)
- `android.permission.VIBRATE`, `WAKE_LOCK`, `FOREGROUND_SERVICE`
- **Excluded in release**: `INTERNET`, `ACCESS_NETWORK_STATE`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`
- **Auto Backup**: `android:allowBackup="false"`

---

## Tech Stack & Structure

- **Frontend**: React Native `0.88.1`, Expo SDK `58`, TypeScript (`strict: true`), Expo Router
- **Native**: Kotlin, Expo Modules API (`modules/notification-bridge/`), Room `2.8.4`, SQLCipher `4.6.1`, Biometric `1.1.0`, WorkManager `2.10.0`
- **Config Plugin**: `plugins/withXNotiSaveAndroid.js` (offline manifest hardening & release signing setup)

```text
XNotiSave/
├── src/
│   ├── app/                  # Routes: (tabs)/, onboarding, apps, privacy, storage, backup
│   ├── components/           # Reusable UI components & modals
│   ├── constants/            # App metadata
│   ├── hooks/                # Archive, permissions, icons, theme, privacy hooks
│   ├── services/             # Native bridge service layer
│   ├── theme/                # Light & Dark tokens and ThemeProvider
│   ├── types/                # Strict TypeScript domain models
│   └── utils/                # Date, redaction, formatting helpers
├── modules/
│   └── notification-bridge/  # Expo native Kotlin module, listener, Room DB, SQLCipher, backup
├── plugins/                  # Expo Android manifest & release signing plugin
├── docs/                     # Native architecture documentation
├── app.json
└── eas.json
```

---

## Getting Started

> **Important:** X NotiSave requires a custom Android development or release build. Expo Go does not include `NotificationListenerService` or custom Kotlin modules.

```bash
# 1. Install dependencies
npm install

# 2. TypeScript & ESLint verification
npx tsc --noEmit
npx eslint .

# 3. Generate native Android project
npx expo prebuild --platform android --clean

# 4. Run Kotlin unit tests
cd android
ANDROID_HOME=~/Library/Android/sdk ./gradlew :xnotisave-notification-bridge:testDebugUnitTest

# 5. Build and run on a connected Android device/emulator
cd ..
ANDROID_HOME=~/Library/Android/sdk npx expo run:android
```

### Release APK
Build locally:
```bash
cd android
ANDROID_HOME=~/Library/Android/sdk ./gradlew :app:assembleRelease
```

Or build via EAS (`eas.json`):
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
Created by **Aksh Patel** — [@AkshPatel10](https://github.com/akshpatel10)
