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
        if (data.isGroupSummary && !data.groupKey.isNullOrBlank()) {
          val hasChild = recordDao.countRecentNonSummaryInGroup(
            packageName = data.packageName,
            groupKey = data.groupKey,
            sinceMs = data.captureTimestamp - 60_000L
          ) > 0
          if (hasChild) {
            return@runInTransaction
          }
        }

        val duplicateTwin = recordDao.findRecentMatchingContent(
          packageName = data.packageName,
          title = data.title,
          text = data.text,
          bigText = data.bigText,
          fromMs = data.postedAt - 10_000L,
          toMs = data.postedAt + 10_000L
        )
        if (duplicateTwin != null) {
          if (duplicateTwin.isSilent && !data.isSilent) {
            recordDao.update(duplicateTwin.copy(isSilent = false))
          }
          return@runInTransaction
        }

        if (!data.isGroupSummary && !data.groupKey.isNullOrBlank()) {
          recordDao.deleteRecentSummaryOnlyInGroup(
            packageName = data.packageName,
            groupKey = data.groupKey,
            sinceMs = data.captureTimestamp - 15_000L
          )
        }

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

        val postedSnapshot = NotificationSnapshotBuilder.fromExtracted(data)
        eventDao.insert(
          NotificationEventEntity(
            id = UUID.randomUUID().toString(),
            notificationKey = data.notificationKey,
            notificationRecordId = recordId,
            eventType = "POSTED",
            eventTimestamp = data.captureTimestamp,
            removalReason = null,
            eventPayload = NotificationSnapshotBuilder.buildPostedPayload(
              flags = data.flags,
              isOngoing = data.isOngoing,
              isSilent = data.isSilent,
              messageCount = data.messages.size,
              snapshot = postedSnapshot
            )
          )
        )

        emittedEventType = "POSTED"
        emittedRecordId = recordId
      } else {
        // Deduplicate identical callbacks (e.g. listener rebind delivering active notifications)
        if (existingActive.contentHash == data.contentHash && existingActive.postedAt == data.postedAt) {
          return@runInTransaction
        }

        val existingMessages = messageDao.getMessagesByRecordId(existingActive.id)
        val previousSnapshot = NotificationSnapshotBuilder.fromRecord(existingActive, existingMessages)
        val nextSnapshot = NotificationSnapshotBuilder.fromExtracted(data)
        val threadDiff = MessageThreadDiff.diff(
          existing = existingMessages,
          incoming = data.messages,
          previousRecordSnapshot = previousSnapshot,
          nextRecordSnapshot = nextSnapshot
        )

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
          if (existingMessages.isEmpty()) {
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
          } else {
            if (threadDiff.editedMessages.isNotEmpty()) {
              messageDao.updateAll(
                threadDiff.editedMessages.map { entry ->
                  entry.existingEntity.copy(
                    messageText = entry.newText,
                    messageTimestamp = entry.newTimestamp
                  )
                }
              )
            }
            if (threadDiff.newMessages.isNotEmpty()) {
              messageDao.insertAll(
                threadDiff.newMessages.map { msg ->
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
          }
        }

        val totalStoredMessages = existingMessages.size + threadDiff.newMessages.size
        eventDao.insert(
          NotificationEventEntity(
            id = UUID.randomUUID().toString(),
            notificationKey = data.notificationKey,
            notificationRecordId = existingActive.id,
            eventType = "UPDATED",
            eventTimestamp = data.captureTimestamp,
            removalReason = null,
            eventPayload = NotificationSnapshotBuilder.buildUpdatedPayload(
              flags = data.flags,
              isOngoing = data.isOngoing,
              isSilent = data.isSilent,
              messageCount = maxOf(data.messages.size, totalStoredMessages),
              updateKind = threadDiff.updateKind,
              contentChanged = threadDiff.contentChanged,
              previous = threadDiff.diffPreviousSnapshot,
              current = threadDiff.diffCurrentSnapshot,
              newMessagesText = threadDiff.newMessagesText
            )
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

        if (fallbackData.isGroupSummary && !fallbackData.groupKey.isNullOrBlank()) {
          val hasChild = recordDao.countRecentNonSummaryInGroup(
            packageName = fallbackData.packageName,
            groupKey = fallbackData.groupKey,
            sinceMs = removedAt - 60_000L
          ) > 0
          if (hasChild) {
            return@runInTransaction
          }
        }

        val duplicateTwin = recordDao.findRecentMatchingContent(
          packageName = fallbackData.packageName,
          title = fallbackData.title,
          text = fallbackData.text,
          bigText = fallbackData.bigText,
          fromMs = fallbackData.postedAt - 10_000L,
          toMs = fallbackData.postedAt + 10_000L
        )
        if (duplicateTwin != null) {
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

  private fun buildRemovalPayload(removalReason: String): String {
    return JSONObject()
      .put("removalReason", removalReason)
      .toString()
  }
}

internal data class NotificationSnapshot(
  val title: String?,
  val body: String?,
  val messagesText: String?
)

internal object NotificationSnapshotBuilder {
  private const val MAX_SNAPSHOT_LENGTH = 2_000

  fun fromExtracted(data: ExtractedNotificationData): NotificationSnapshot {
    return create(
      title = data.title,
      conversationTitle = data.conversationTitle,
      sender = data.sender,
      bigText = data.bigText,
      text = data.text,
      textLines = data.textLines,
      subText = data.subText,
      summaryText = data.summaryText,
      messages = data.messages.map { it.sender to it.messageText }
    )
  }

  fun fromRecord(
    record: NotificationRecordEntity,
    messages: List<NotificationMessageEntity>
  ): NotificationSnapshot {
    return create(
      title = record.title,
      conversationTitle = record.conversationTitle,
      sender = record.sender,
      bigText = record.bigText,
      text = record.text,
      textLines = record.textLines,
      subText = record.subText,
      summaryText = record.summaryText,
      messages = messages.map { it.sender to it.messageText }
    )
  }

  fun buildPostedPayload(
    flags: Int,
    isOngoing: Boolean,
    isSilent: Boolean,
    messageCount: Int,
    snapshot: NotificationSnapshot
  ): String {
    return baseJson(flags, isOngoing, isSilent, messageCount)
      .applySnapshot(snapshot, prefix = null)
      .toString()
  }

  fun buildUpdatedPayload(
    flags: Int,
    isOngoing: Boolean,
    isSilent: Boolean,
    messageCount: Int,
    updateKind: String,
    contentChanged: Boolean,
    previous: NotificationSnapshot,
    current: NotificationSnapshot,
    newMessagesText: String? = null
  ): String {
    return baseJson(flags, isOngoing, isSilent, messageCount)
      .put("updateKind", updateKind)
      .put("contentChanged", contentChanged)
      .apply {
        if (!newMessagesText.isNullOrBlank()) {
          put("newMessagesText", truncate(newMessagesText))
        }
      }
      .applySnapshot(current, prefix = null)
      .applySnapshot(previous, prefix = "previous")
      .toString()
  }

  private fun create(
    title: String?,
    conversationTitle: String?,
    sender: String?,
    bigText: String?,
    text: String?,
    textLines: String?,
    subText: String?,
    summaryText: String?,
    messages: List<Pair<String?, String>>
  ): NotificationSnapshot {
    val resolvedTitle = firstNonBlank(title, conversationTitle, sender)?.let(::truncate)
    val resolvedBody = firstNonBlank(bigText, text, textLines, subText, summaryText)?.let(::truncate)
    val formattedMessages = formatMessages(messages, resolvedBody)
    return NotificationSnapshot(
      title = resolvedTitle,
      body = resolvedBody,
      messagesText = formattedMessages
    )
  }

  private fun formatMessages(
    messages: List<Pair<String?, String>>,
    resolvedBody: String?
  ): String? {
    if (messages.isEmpty()) return null
    if (messages.size == 1 && resolvedBody != null && messages[0].second.trim() == resolvedBody) {
      return null
    }
    val joined = messages.joinToString("\n") { (msgSender, msgText) ->
      val cleanSender = msgSender?.trim()?.takeIf { it.isNotEmpty() }
      val cleanText = msgText.trim()
      if (cleanSender != null) "$cleanSender: $cleanText" else cleanText
    }.trim()
    if (joined.isEmpty() || joined == resolvedBody) return null
    return truncate(joined)
  }

  private fun baseJson(
    flags: Int,
    isOngoing: Boolean,
    isSilent: Boolean,
    messageCount: Int
  ): JSONObject {
    return JSONObject()
      .put("flags", flags)
      .put("isOngoing", isOngoing)
      .put("isSilent", isSilent)
      .put("messageCount", messageCount)
  }

  private fun JSONObject.applySnapshot(
    snapshot: NotificationSnapshot,
    prefix: String?
  ): JSONObject {
    val titleKey = if (prefix == null) "title" else "${prefix}Title"
    val bodyKey = if (prefix == null) "body" else "${prefix}Body"
    val messagesKey = if (prefix == null) "messagesText" else "${prefix}MessagesText"
    if (snapshot.title != null) put(titleKey, snapshot.title)
    if (snapshot.body != null) put(bodyKey, snapshot.body)
    if (snapshot.messagesText != null) put(messagesKey, snapshot.messagesText)
    return this
  }

  private fun firstNonBlank(vararg values: String?): String? {
    return values.firstOrNull { !it.isNullOrBlank() }?.trim()
  }

  private fun truncate(value: String): String {
    return if (value.length > MAX_SNAPSHOT_LENGTH) {
      value.substring(0, MAX_SNAPSHOT_LENGTH)
    } else {
      value
    }
  }
}

internal data class EditedMessageEntry(
  val existingEntity: NotificationMessageEntity,
  val newText: String,
  val newTimestamp: Long
)

internal data class ThreadDiffResult(
  val updateKind: String,
  val contentChanged: Boolean,
  val editedMessages: List<EditedMessageEntry>,
  val newMessages: List<ExtractedMessage>,
  val diffPreviousSnapshot: NotificationSnapshot,
  val diffCurrentSnapshot: NotificationSnapshot,
  val newMessagesText: String?
)

internal object MessageThreadDiff {
  private const val SINGLE_MESSAGE_EDIT_WINDOW_MS = 900_000L

  fun diff(
    existing: List<NotificationMessageEntity>,
    incoming: List<ExtractedMessage>,
    previousRecordSnapshot: NotificationSnapshot,
    nextRecordSnapshot: NotificationSnapshot
  ): ThreadDiffResult {
    if (existing.isEmpty() && incoming.isEmpty()) {
      val changed = previousRecordSnapshot != nextRecordSnapshot
      return ThreadDiffResult(
        updateKind = if (changed) "EDITED" else "REFRESH",
        contentChanged = changed,
        editedMessages = emptyList(),
        newMessages = emptyList(),
        diffPreviousSnapshot = previousRecordSnapshot,
        diffCurrentSnapshot = nextRecordSnapshot,
        newMessagesText = null
      )
    }

    if (existing.isEmpty() && incoming.isNotEmpty()) {
      val priorText = previousRecordSnapshot.body?.trim()
      val matchedIdx = if (!priorText.isNullOrEmpty()) {
        incoming.indexOfFirst { it.messageText.trim() == priorText }
      } else {
        -1
      }
      if (matchedIdx >= 0 && incoming.size > 1) {
        val added = incoming.filterIndexed { idx, _ -> idx != matchedIdx }
        return ThreadDiffResult(
          updateKind = "NEW_MESSAGE",
          contentChanged = false,
          editedMessages = emptyList(),
          newMessages = added,
          diffPreviousSnapshot = NotificationSnapshot(null, null, null),
          diffCurrentSnapshot = NotificationSnapshot(null, null, null),
          newMessagesText = formatMessageList(added)
        )
      }
      val addedAll = formatMessageList(incoming)
      return ThreadDiffResult(
        updateKind = "NEW_MESSAGE",
        contentChanged = false,
        editedMessages = emptyList(),
        newMessages = incoming,
        diffPreviousSnapshot = NotificationSnapshot(null, null, null),
        diffCurrentSnapshot = NotificationSnapshot(null, null, null),
        newMessagesText = addedAll
      )
    }

    if (incoming.isEmpty()) {
      val changed = previousRecordSnapshot.title != nextRecordSnapshot.title ||
        previousRecordSnapshot.body != nextRecordSnapshot.body
      return ThreadDiffResult(
        updateKind = if (changed) "EDITED" else "REFRESH",
        contentChanged = changed,
        editedMessages = emptyList(),
        newMessages = emptyList(),
        diffPreviousSnapshot = previousRecordSnapshot,
        diffCurrentSnapshot = nextRecordSnapshot,
        newMessagesText = null
      )
    }

    val usedExisting = BooleanArray(existing.size)
    val matchedIncoming = BooleanArray(incoming.size)

    // Pass 1: exact (sender, timestamp, text) match
    for (i in incoming.indices) {
      val inc = incoming[i]
      val incSender = inc.sender?.trim().orEmpty()
      val incText = inc.messageText.trim()
      val exactIdx = existing.indices.firstOrNull { exIdx ->
        !usedExisting[exIdx] &&
          existing[exIdx].sender?.trim().orEmpty() == incSender &&
          existing[exIdx].messageTimestamp == inc.messageTimestamp &&
          existing[exIdx].messageText.trim() == incText
      }
      if (exactIdx != null) {
        usedExisting[exactIdx] = true
        matchedIncoming[i] = true
      }
    }

    val editedEntries = mutableListOf<EditedMessageEntry>()
    // Pass 2: same (sender, timestamp) with modified text -> genuine message edit/deletion
    for (i in incoming.indices) {
      if (matchedIncoming[i]) continue
      val inc = incoming[i]
      val incSender = inc.sender?.trim().orEmpty()
      val editIdx = existing.indices.firstOrNull { exIdx ->
        !usedExisting[exIdx] &&
          existing[exIdx].sender?.trim().orEmpty() == incSender &&
          existing[exIdx].messageTimestamp == inc.messageTimestamp
      }
      if (editIdx != null) {
        usedExisting[editIdx] = true
        matchedIncoming[i] = true
        editedEntries.add(
          EditedMessageEntry(
            existingEntity = existing[editIdx],
            newText = inc.messageText,
            newTimestamp = inc.messageTimestamp
          )
        )
      }
    }

    // Pass 3: single-message DM fallback if OS refreshed timestamp slightly during edit/deletion
    if (existing.size == 1 &&
      incoming.size == 1 &&
      !usedExisting[0] &&
      !matchedIncoming[0] &&
      existing[0].sender?.trim().orEmpty() == incoming[0].sender?.trim().orEmpty() &&
      kotlin.math.abs(incoming[0].messageTimestamp - existing[0].messageTimestamp) <= SINGLE_MESSAGE_EDIT_WINDOW_MS
    ) {
      usedExisting[0] = true
      matchedIncoming[0] = true
      editedEntries.add(
        EditedMessageEntry(
          existingEntity = existing[0],
          newText = incoming[0].messageText,
          newTimestamp = incoming[0].messageTimestamp
        )
      )
    }

    val addedMessages = incoming.filterIndexed { idx, _ -> !matchedIncoming[idx] }

    if (editedEntries.isNotEmpty()) {
      val prevEditedText = editedEntries.joinToString("\n") {
        formatSingleMessage(it.existingEntity.sender, it.existingEntity.messageText)
      }
      val nextEditedText = editedEntries.joinToString("\n") {
        formatSingleMessage(it.existingEntity.sender, it.newText)
      }
      return ThreadDiffResult(
        updateKind = "EDITED",
        contentChanged = true,
        editedMessages = editedEntries,
        newMessages = addedMessages,
        diffPreviousSnapshot = NotificationSnapshot(
          title = previousRecordSnapshot.title,
          body = prevEditedText,
          messagesText = null
        ),
        diffCurrentSnapshot = NotificationSnapshot(
          title = nextRecordSnapshot.title,
          body = nextEditedText,
          messagesText = null
        ),
        newMessagesText = if (addedMessages.isNotEmpty()) formatMessageList(addedMessages) else null
      )
    }

    if (addedMessages.isNotEmpty()) {
      return ThreadDiffResult(
        updateKind = "NEW_MESSAGE",
        contentChanged = false,
        editedMessages = emptyList(),
        newMessages = addedMessages,
        diffPreviousSnapshot = NotificationSnapshot(null, null, null),
        diffCurrentSnapshot = NotificationSnapshot(null, null, null),
        newMessagesText = formatMessageList(addedMessages)
      )
    }

    return ThreadDiffResult(
      updateKind = "REFRESH",
      contentChanged = false,
      editedMessages = emptyList(),
      newMessages = emptyList(),
      diffPreviousSnapshot = NotificationSnapshot(null, null, null),
      diffCurrentSnapshot = NotificationSnapshot(null, null, null),
      newMessagesText = null
    )
  }

  private fun formatSingleMessage(sender: String?, text: String): String {
    val cleanSender = sender?.trim()?.takeIf { it.isNotEmpty() }
    val cleanText = text.trim()
    return if (cleanSender != null) "$cleanSender: $cleanText" else cleanText
  }

  private fun formatMessageList(messages: List<ExtractedMessage>): String? {
    if (messages.isEmpty()) return null
    return messages.joinToString("\n") { formatSingleMessage(it.sender, it.messageText) }.trim()
      .takeIf { it.isNotEmpty() }
  }
}

