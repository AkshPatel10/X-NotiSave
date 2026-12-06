<div align="center">
  <img src="./assets/images/icon.png" alt="X NotiSave Logo" width="96" height="96" />
  <h1>X NotiSave</h1>
  <p><strong>A private, 100% offline Android app that saves your notification history.</strong></p>
  <p>Current version: <code>v1.1.3</code> • Built with React Native, Expo, TypeScript, and Kotlin.</p>
  <p>
    <a href="https://github.com/AkshPatel10/X-NotiSave/releases/download/v1.1.3/X-NotiSave-v1.1.3.apk"><strong>Download APK (v1.1.3)</strong></a>
    •
    <a href="https://github.com/AkshPatel10/X-NotiSave/releases/latest">GitHub Releases</a>
  </p>
</div>

---

## About the App

**X NotiSave** saves notifications from all apps on your Android phone — chats, emails, bank alerts, OTPs, shopping updates, and more — so you can read them later even if you swipe them away or the app removes them.

Everything stays strictly on your phone:
- **100% Offline**: No internet permission in the app, no cloud sync, no servers.
- **No Tracking**: Zero ads, analytics, or telemetry.
- **No AI**: Notification data is never sent anywhere or processed by AI.
- **Encrypted Storage**: Your saved database is encrypted locally on your device.

---

## What It Can Do

### 1. Automatic Notification Capture
- Saves notifications in the background across all installed apps (even when X NotiSave is closed).
- Tracks when a notification arrives, gets updated, or gets removed (and why — e.g. dismissed by you, opened, or cleared by the app).
- **Edit & Duplicate Handling**: Updates active notifications in place, separates new group-chat messages (`NEW MSG`) from real message edits/deletions (`Before` / `After`), and merges duplicate silent clones or redundant group summaries automatically.
- Keeps listening automatically after a phone reboot or app update.

### 2. Offline Analytics Dashboard
- **Summary Overview**: Compact card showing total unique notifications, daily average, most active app, peak activity hour, and honest comparison against the previous period when enough history exists.
- **Global Filters**: Filter the whole dashboard by date (`Today`, `Yesterday`, `Last 7d`, `Last 30d`, `Last 90d`, `This Month`, `Prev Month`, or an interactive calendar range picker) and multi-select app filter with search.
- **Interactive Charts**:
  - **Volume Over Time**: Hourly or daily line/area chart where tapping any point lets you jump straight to History for that time window.
  - **App Breakdown**: Horizontal ranked bars with app icons, percentage share, and `Others` grouping; tap any app to drill down into its trends and open its History.
  - **Activity Heatmap**: Weekly 7×24 weekday-by-hour grid; tap any cell to inspect notifications for that day and hour.
- **Insights**: Weekday vs weekend split, peak hours, top 3 app concentration, quietest day, and notification types (`Regular`, `Silent`, `Ongoing`).

### 3. Clean History & Search
- **Two Views**: Switch between a chronological feed (grouped by Today, Yesterday, and dates) or an app-grouped dropdown view.
- **Fast Search**: Search by app name, sender, title, or message text.
- **Collapsible Filters**: Filter by app, date range (`Today`, `Yesterday`, `Last 7 Days`, `Last 30 Days`, or calendar date picker), event status, and sort order (`Newest` / `Oldest`).
- **Detail Popup**: Tap any notification to inspect full text, chat messages, edit history (`Before` / `After`), event timeline, or permanently redact/delete that entry.

### 4. App Controls & Privacy
- **App Lock**: Optional fingerprint or PIN lock (`BiometricPrompt`) when opening the app or returning from background.
- **Hide Sensitive Content**: Option to mask OTP digits in the UI, hide previews globally, or hide previews for specific apps without erasing saved data.
- **App Management**: Choose which apps to record or ignore, view real app icons, and clear history per app.
- **Auto Cleanup**: Optional automatic deletion after `7`, `30`, `90`, or `180` days (active and ongoing notifications are kept).

### 5. Storage & Backup
- **Storage View**: Check database size, saved counts, and free phone space, or clear old notifications anytime.
- **JSON Backup & Restore**:
  - Export all notifications — or pick specific apps and date ranges — to your phone or via Share.
  - Protect backups with an optional password (`PBKDF2` + `AES-GCM` encryption).
  - Includes your app exclude/privacy rules alongside your notifications.
  - Preview duplicate vs new items before restoring in **Merge** or **Replace** mode.

---

## Permissions Used

Verified from the release APK:
- `BIND_NOTIFICATION_LISTENER_SERVICE` — reads incoming notifications locally.
- `RECEIVE_BOOT_COMPLETED` — resumes listening and cleanup schedules after reboot.
- `USE_BIOMETRIC` / `USE_FINGERPRINT` — optional app lock.
- `VIBRATE`, `WAKE_LOCK`, `FOREGROUND_SERVICE` — standard Android background/UI support.
- **Not requested in release**: `INTERNET`, `ACCESS_NETWORK_STATE`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`.

---

## Architecture

```text
Android System Notifications
        │
        ▼
XNotiSaveListenerService (Kotlin NotificationListenerService)
        │
        ▼
NotificationDataExtractor (Title, text, chat messages, flags)
        │
        ▼
NotificationEventProcessor (Background queue, deduplication, diff snapshots)
        │
        ▼
XNotiSaveDatabase (Room SQLite + SQLCipher + Android Keystore)
        │
        ▼
NotificationBridgeModule (Expo native bridge, SQL analytics, Biometric, WorkManager, SAF backup)
        │
        ▼
React Native UI (Analytics Dashboard, History, Details, Apps, Privacy, Storage, Backup)
```

- **Local Database**: Room SQLite (`version 2`) encrypted with **SQLCipher** (`AES-256`) using a random key protected by `AndroidKeyStore`.
- **Tables**:
  - `notification_records` — saved notifications and current state.
  - `notification_events` — `POSTED` / `UPDATED` / `REMOVED` timeline, removal reasons, and edit snapshots.
  - `notification_messages` — individual chat messages for messaging notifications.
  - `monitored_apps` — per-app exclude and preview-mask settings.

---

## Tech Stack & Project Structure

- **App UI**: React Native `0.88.1`, Expo SDK `58`, TypeScript, Expo Router
- **Android Native**: Kotlin, Expo Modules API, Room `2.8.4`, SQLCipher `4.6.1`, Biometric `1.1.0`, WorkManager `2.10.0`
- **Build Plugin**: `plugins/withXNotiSaveAndroid.js` (manifest & release signing setup)

```text
XNotiSave/
├── src/
│   ├── app/                  # Screens: tabs, onboarding, apps, privacy, storage, backup
│   ├── components/           # UI components, charts, detail popup, custom dialogs
│   ├── constants/            # App constants
│   ├── hooks/                # Archive, permissions, icons, theme, privacy hooks
│   ├── services/             # Bridge calls to native Android
│   ├── theme/                # Light & Dark theme colors
│   ├── types/                # TypeScript types
│   └── utils/                # Date, OTP masking, and formatting helpers
├── modules/
│   └── notification-bridge/  # Kotlin notification service, Room DB, SQLCipher, backup
├── plugins/                  # Expo Android config plugin
├── docs/                     # Detailed native docs
├── app.json
└── eas.json
```

---

## Getting Started

> **Note:** X NotiSave needs a custom Android build (`NotificationListenerService` and Kotlin modules do not run in Expo Go).

```bash
# 1. Install dependencies
npm install

# 2. Run TypeScript & ESLint checks
npx tsc --noEmit
npx eslint .

# 3. Generate native Android files
npx expo prebuild --platform android --clean

# 4. Run Kotlin unit tests
cd android
ANDROID_HOME=~/Library/Android/sdk ./gradlew :xnotisave-notification-bridge:testDebugUnitTest

# 5. Run on a connected Android device/emulator
cd ..
ANDROID_HOME=~/Library/Android/sdk npx expo run:android
```

### Build Release APK
Local Gradle build:
```bash
cd android
ANDROID_HOME=~/Library/Android/sdk ./gradlew :app:assembleRelease
```

Or via EAS (`eas.json`):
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
