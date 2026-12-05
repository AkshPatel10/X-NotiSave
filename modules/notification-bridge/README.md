# notification-bridge (Phase 2)

Native Kotlin Expo Module and `NotificationListenerService` + Room SQLite persistence layer for **X NotiSave**.

## Components
- `XNotiSaveListenerService`: Android `NotificationListenerService` capturing `POSTED`, `UPDATED`, and `REMOVED` events across all apps, independent of React Native UI.
- `NotificationDataExtractor`: Defensive extraction of title, text, big text, text lines, subtext, summary, conversation title, `MessagingStyle` messages, sender, channel, category, group flags, ongoing/clearable/silent flags.
- `NotificationEventProcessor`: Single-threaded transactional persistence to Room with SHA-256 content-hash deduplication.
- `db/`: Room SQLite entities (`NotificationRecordEntity`, `NotificationEventEntity`, `NotificationMessageEntity`, `MonitoredAppEntity`), DAOs, indexes, and non-destructive migration scaffold.
- `BootAndUpdateReceiver`: Requests `NotificationListenerService.requestRebind` on `BOOT_COMPLETED` and `MY_PACKAGE_REPLACED` when access is granted.
- `NotificationBridgeModule`: Expo Modules API bridge exposing Room queries, settings intents, app exclusions, app icons, storage stats, and live UI refresh events.
