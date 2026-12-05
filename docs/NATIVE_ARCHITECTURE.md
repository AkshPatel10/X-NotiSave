# X NotiSave — Native Android Architecture

## 1. Architecture Pipeline
```
Android Notification System
        |
        v
XNotiSaveListenerService (Kotlin NotificationListenerService)
        |
        v
NotificationDataExtractor (Defensive extras, MessagingStyle, group, silent flags)
        |
        v
NotificationEventProcessor (SingleThreadExecutor, SHA-256 deduplication, Room TX)
        |
        v
XNotiSaveDatabase (Room v2 + SQLCipher AES-256 + Android Keystore master key)
        |
        v
NotificationBridgeModule (Expo Modules API + BiometricPrompt + WorkManager Retention)
        |
        v
React Native TypeScript Services & UI
```

## 2. Database Encryption & Migrations (`security/DatabaseKeyManager.kt`, `db/XNotiSaveDatabase.kt`)
- **Key Generation & Wrapping**: `DatabaseKeyManager` generates a 32-byte random passphrase via `SecureRandom`, wraps it with an `AndroidKeyStore` `AES/GCM/NoPadding` 256-bit key (`xnotisave_db_master_key_v1`), and stores only the encrypted `{ iv, ciphertext }` blob in `filesDir/xnotisave_key.bin`.
- **SQLCipher Integration**: Room opens `xnotisave_archive.db` via `net.zetetic.database.sqlcipher.SupportOpenHelperFactory`.
- **Plaintext-to-Encrypted Migration**: If an existing Phase 2 unencrypted SQLite file (`SQLite format 3\0`) is detected, `XNotiSaveDatabase` checkpoints its WAL, exports all tables/indexes/rows via `sqlcipher_export`, verifies readability with the passphrase, and atomically swaps the file. Original files are never deleted if migration or key unwrap fails.
- **Schema Migration (`MIGRATION_1_2`)**: Adds `notification_records.isPermanentlyRedacted` and `monitored_apps.redactPreviews` non-destructively.

## 3. Privacy, Biometrics & Retention
- **Non-secret Preferences (`privacy/PrivacyPreferences.kt`)**: Stores `retentionDays`, `redactOtpInUi`, `hideSensitivePreviews`, `biometricLockEnabled`, and `lastRetentionCleanupAt` (never keys).
- **Biometric / Device Credential (`security/BiometricAuthHelper.kt`)**: Uses `androidx.biometric.BiometricPrompt` (`BIOMETRIC_STRONG | BIOMETRIC_WEAK | DEVICE_CREDENTIAL` on API 30+, `setDeviceCredentialAllowed(true)` on API 24–29).
- **Retention Cleanup (`retention/RetentionManager.kt`, `RetentionCleanupWorker.kt`)**: Runs every 24h via `WorkManager` and skips active (`isActive = 1`) and ongoing (`isOngoing = 1`) notifications.

## 4. Offline Privacy & Release Signing (`plugins/withXNotiSaveAndroid.js`)
- Strips `INTERNET`, `ACCESS_NETWORK_STATE`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, and `SYSTEM_ALERT_WINDOW` from `main/AndroidManifest.xml` and removes them via `tools:node="remove"` in `release/AndroidManifest.xml`.
- Sets `android:allowBackup="false"`.
- Configures `signingConfigs.release` in `android/app/build.gradle` from gitignored `android/keystore.properties` or `XNOTISAVE_KEYSTORE_*` environment variables.
