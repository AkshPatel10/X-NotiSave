package com.xnotisave.bridge

import android.content.Context
import android.service.notification.NotificationListenerService.RankingMap
import android.service.notification.StatusBarNotification
import android.util.Log
import com.xnotisave.bridge.db.MonitoredAppEntity
import com.xnotisave.bridge.db.NotificationEventEntity
import com.xnotisave.bridge.db.NotificationMessageEntity
import com.xnotisave.bridge.db.NotificationRecordEntity
import com.xnotisave.bridge.db.XNotiSaveDatabase
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

object NotificationEventProcessor {
  private const val TAG = "XNotiSaveProcessor"
  private val dbExecutor: ExecutorService = Executors.newSingleThreadExecutor()

  fun processPostedAsync(
    context: Context,
    sbn: StatusBarNotification,
    rankingMap: RankingMap?
  ) {
    val appContext = context.applicationContext
    if (sbn.packageName == appContext.packageName) {
      return
    }

    val extracted = NotificationDataExtractor.extract(appContext, sbn, rankingMap) ?: return

    dbExecutor.execute {
      try {
        persistPosted(appContext, extracted)
      } catch (t: Throwable) {
        // Never log notification content; log only safe error class
        Log.e(TAG, "Failed to persist posted notification: ${t.javaClass.simpleName}")
      }
    }
  }

  fun processRemovedAsync(
    context: Context,
    sbn: StatusBarNotification,
    rankingMap: RankingMap?,
    reason: Int?
  ) {
    val appContext = context.applicationContext
    if (sbn.packageName == appContext.packageName) {
      return
    }

    val notificationKey = sbn.key ?: "${sbn.id}|${sbn.packageName}"
    val removalReason = RemovalReasonMapper.map(reason)
    val removedAt = System.currentTimeMillis()
    val fallbackExtracted = NotificationDataExtractor.extract(appContext, sbn, rankingMap)

    dbExecutor.execute {
      try {
        persistRemoved(appContext, notificationKey, removalReason, removedAt, fallbackExtracted)
      } catch (t: Throwable) {
        Log.e(TAG, "Failed to persist removed notification: ${t.javaClass.simpleName}")
      }
    }
  }

  private fun persistPosted(
    appContext: Context,
    data: ExtractedNotificationData
  ) {
    val db = XNotiSaveDatabase.getInstance(appContext)
    val recordDao = db.notificationRecordDao()
    val eventDao = db.notificationEventDao()
    val messageDao = db.notificationMessageDao()
    val appDao = db.monitoredAppDao()

    var emittedEventType: String? = null
    var emittedRecordId: String? = null

    db.runInTransaction {
      val inserted = appDao.insertIfAbsent(
        MonitoredAppEntity(
          packageName = data.packageName,
          appName = data.appName,
          isExcluded = false,
          firstSeenAt = data.captureTimestamp,
          lastNotificationAt = data.captureTimestamp
        )
      )
      if (inserted == -1L) {
        appDao.updateMetadata(
          packageName = data.packageName,
          appName = data.appName,
          lastNotificationAt = data.captureTimestamp
        )
      }

      val monitoredApp = appDao.getByPackageName(data.packageName)
      if (monitoredApp?.isExcluded == true) {
        return@runInTransaction
      }

      val existingActive = recordDao.getActiveByKey(data.notificationKey)
      if (existingActive == null) {
        val recordId = UUID.randomUUID().toString()
        recordDao.insert(
          NotificationRecordEntity(
            id = recordId,
            notificationKey = data.notificationKey,
            packageName = data.packageName,
            appName = data.appName,
            notificationId = data.notificationId,
            tag = data.tag,
            title = data.title,
            text = data.text,
            bigText = data.bigText,
            textLines = data.textLines,
            subText = data.subText,
            summaryText = data.summaryText,
            conversationTitle = data.conversationTitle,
            sender = data.sender,
            category = data.category,
            channelId = data.channelId,
            groupKey = data.groupKey,
            flags = data.flags,
            postedAt = data.postedAt,
            firstCapturedAt = data.captureTimestamp,
            lastUpdatedAt = data.captureTimestamp,
            isOngoing = data.isOngoing,
            isClearable = data.isClearable,
            isSilent = data.isSilent,
            isGroupSummary = data.isGroupSummary,
            isActive = true,
            contentHash = data.contentHash
          )
        )

        if (data.messages.isNotEmpty()) {
          messageDao.insertAll(
            data.messages.map { msg ->
              NotificationMessageEntity(
                id = UUID.randomUUID().toString(),
                notificationRecordId = recordId,
                sender = msg.sender,
                messageText = msg.messageText,
                messageTimestamp = msg.messageTimestamp
              )
            }
          )
        }

        eventDao.insert(
          NotificationEventEntity(
            id = UUID.randomUUID().toString(),
            notificationKey = data.notificationKey,
            notificationRecordId = recordId,
            eventType = "POSTED",
            eventTimestamp = data.captureTimestamp,
            removalReason = null,
            eventPayload = buildEventPayload(data.flags, data.isOngoing, data.isSilent, data.messages.size)
          )
        )

        emittedEventType = "POSTED"
        emittedRecordId = recordId
      } else {
        // Deduplicate identical callbacks (e.g. listener rebind delivering active notifications)
        if (existingActive.contentHash == data.contentHash && existingActive.postedAt == data.postedAt) {
          return@runInTransaction
        }

        val updatedRecord = existingActive.copy(
          appName = data.appName,
          title = data.title,
          text = data.text,
          bigText = data.bigText,
          textLines = data.textLines,
          subText = data.subText,
          summaryText = data.summaryText,
          conversationTitle = data.conversationTitle,
          sender = data.sender,
          category = data.category,
          channelId = data.channelId,
          groupKey = data.groupKey,
          flags = data.flags,
          postedAt = data.postedAt,
          lastUpdatedAt = data.captureTimestamp,
          isOngoing = data.isOngoing,
          isClearable = data.isClearable,
          isSilent = data.isSilent,
          isGroupSummary = data.isGroupSummary,
          contentHash = data.contentHash
        )
        recordDao.update(updatedRecord)

        if (data.messages.isNotEmpty()) {
          messageDao.deleteByRecordId(existingActive.id)
          messageDao.insertAll(
            data.messages.map { msg ->
              NotificationMessageEntity(
                id = UUID.randomUUID().toString(),
                notificationRecordId = existingActive.id,
                sender = msg.sender,
                messageText = msg.messageText,
                messageTimestamp = msg.messageTimestamp
              )
            }
          )
        }

        eventDao.insert(
          NotificationEventEntity(
            id = UUID.randomUUID().toString(),
            notificationKey = data.notificationKey,
            notificationRecordId = existingActive.id,
            eventType = "UPDATED",
            eventTimestamp = data.captureTimestamp,
            removalReason = null,
            eventPayload = buildEventPayload(data.flags, data.isOngoing, data.isSilent, data.messages.size)
          )
        )

        emittedEventType = "UPDATED"
        emittedRecordId = existingActive.id
      }
    }

    val recordId = emittedRecordId
    val eventType = emittedEventType
    if (recordId != null && eventType != null) {
      ListenerStateManager.notifyDatabaseUpdated(recordId, data.packageName, eventType)
    }
  }

  private fun persistRemoved(
    appContext: Context,
    notificationKey: String,
    removalReason: String,
    removedAt: Long,
    fallbackData: ExtractedNotificationData?
  ) {
    val db = XNotiSaveDatabase.getInstance(appContext)
    val recordDao = db.notificationRecordDao()
    val eventDao = db.notificationEventDao()
    val messageDao = db.notificationMessageDao()
    val appDao = db.monitoredAppDao()

    var emittedRecordId: String? = null
    var emittedPackageName: String? = null

    db.runInTransaction {
      val existingActive = recordDao.getActiveByKey(notificationKey)
      if (existingActive != null) {
        recordDao.update(
          existingActive.copy(
            isActive = false,
            lastUpdatedAt = removedAt
          )
        )
        eventDao.insert(
          NotificationEventEntity(
            id = UUID.randomUUID().toString(),
            notificationKey = notificationKey,
            notificationRecordId = existingActive.id,
            eventType = "REMOVED",
            eventTimestamp = removedAt,
            removalReason = removalReason,
            eventPayload = buildRemovalPayload(removalReason)
          )
        )
        emittedRecordId = existingActive.id
        emittedPackageName = existingActive.packageName
      } else if (fallbackData != null) {
        val monitoredApp = appDao.getByPackageName(fallbackData.packageName)
        if (monitoredApp?.isExcluded == true) {
          return@runInTransaction
        }

        appDao.insertIfAbsent(
          MonitoredAppEntity(
            packageName = fallbackData.packageName,
            appName = fallbackData.appName,
            isExcluded = false,
            firstSeenAt = removedAt,
            lastNotificationAt = removedAt
          )
        )

        val recordId = UUID.randomUUID().toString()
        recordDao.insert(
          NotificationRecordEntity(
            id = recordId,
            notificationKey = fallbackData.notificationKey,
            packageName = fallbackData.packageName,
            appName = fallbackData.appName,
            notificationId = fallbackData.notificationId,
            tag = fallbackData.tag,
            title = fallbackData.title,
            text = fallbackData.text,
            bigText = fallbackData.bigText,
            textLines = fallbackData.textLines,
            subText = fallbackData.subText,
            summaryText = fallbackData.summaryText,
            conversationTitle = fallbackData.conversationTitle,
            sender = fallbackData.sender,
            category = fallbackData.category,
            channelId = fallbackData.channelId,
            groupKey = fallbackData.groupKey,
            flags = fallbackData.flags,
            postedAt = fallbackData.postedAt,
            firstCapturedAt = removedAt,
            lastUpdatedAt = removedAt,
            isOngoing = fallbackData.isOngoing,
            isClearable = fallbackData.isClearable,
            isSilent = fallbackData.isSilent,
            isGroupSummary = fallbackData.isGroupSummary,
            isActive = false,
            contentHash = fallbackData.contentHash
          )
        )

        if (fallbackData.messages.isNotEmpty()) {
          messageDao.insertAll(
            fallbackData.messages.map { msg ->
              NotificationMessageEntity(
                id = UUID.randomUUID().toString(),
                notificationRecordId = recordId,
                sender = msg.sender,
                messageText = msg.messageText,
                messageTimestamp = msg.messageTimestamp
              )
            }
          )
        }

        eventDao.insert(
          NotificationEventEntity(
            id = UUID.randomUUID().toString(),
            notificationKey = fallbackData.notificationKey,
            notificationRecordId = recordId,
            eventType = "REMOVED",
            eventTimestamp = removedAt,
            removalReason = removalReason,
            eventPayload = buildRemovalPayload(removalReason)
          )
        )
        emittedRecordId = recordId
        emittedPackageName = fallbackData.packageName
      }
    }

    val recordId = emittedRecordId
    val pkg = emittedPackageName
    if (recordId != null && pkg != null) {
      ListenerStateManager.notifyDatabaseUpdated(recordId, pkg, "REMOVED")
    }
  }

  private fun buildEventPayload(
    flags: Int,
    isOngoing: Boolean,
    isSilent: Boolean,
    messageCount: Int
  ): String {
    return JSONObject()
      .put("flags", flags)
      .put("isOngoing", isOngoing)
      .put("isSilent", isSilent)
      .put("messageCount", messageCount)
      .toString()
  }

  private fun buildRemovalPayload(removalReason: String): String {
    return JSONObject()
      .put("removalReason", removalReason)
      .toString()
  }
}

