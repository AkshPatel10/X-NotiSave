package com.xnotisave.bridge

import android.app.Notification
import android.app.NotificationManager
import android.app.Person
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Parcelable
import android.service.notification.NotificationListenerService.Ranking
import android.service.notification.NotificationListenerService.RankingMap
import android.service.notification.StatusBarNotification
import java.security.MessageDigest

data class ExtractedMessage(
  val sender: String?,
  val messageText: String,
  val messageTimestamp: Long
)

data class ExtractedNotificationData(
  val notificationKey: String,
  val packageName: String,
  val appName: String,
  val notificationId: Int,
  val tag: String?,
  val title: String?,
  val text: String?,
  val bigText: String?,
  val textLines: String?,
  val subText: String?,
  val summaryText: String?,
  val conversationTitle: String?,
  val sender: String?,
  val category: String?,
  val channelId: String?,
  val groupKey: String?,
  val flags: Int,
  val postedAt: Long,
  val captureTimestamp: Long,
  val isOngoing: Boolean,
  val isClearable: Boolean,
  val isSilent: Boolean,
  val isGroupSummary: Boolean,
  val messages: List<ExtractedMessage>,
  val contentHash: String
)

object NotificationDataExtractor {
  private const val MAX_FIELD_LENGTH = 32_768
  private const val MAX_LINE_COUNT = 50

  fun extract(
    context: Context,
    sbn: StatusBarNotification,
    rankingMap: RankingMap?
  ): ExtractedNotificationData? {
    val notification = sbn.notification ?: return null
    val extras = notification.extras ?: Bundle.EMPTY
    val packageName = sbn.packageName ?: return null
    val captureTimestamp = System.currentTimeMillis()
    val postedAt = if (sbn.postTime > 0L) sbn.postTime else captureTimestamp

    val appName = resolveAppName(context, packageName)
    val rawTitle = safeCharSequence(extras, Notification.EXTRA_TITLE)
      ?: safeCharSequence(extras, Notification.EXTRA_TITLE_BIG)
    val text = safeCharSequence(extras, Notification.EXTRA_TEXT)
    val bigText = safeCharSequence(extras, Notification.EXTRA_BIG_TEXT)
    val textLines = extractTextLines(extras)
    val subText = safeCharSequence(extras, Notification.EXTRA_SUB_TEXT)
    val summaryText = safeCharSequence(extras, Notification.EXTRA_SUMMARY_TEXT)
    val conversationTitle = safeCharSequence(extras, Notification.EXTRA_CONVERSATION_TITLE)

    val messages = extractMessagingStyleMessages(extras, postedAt)
    val messagingPersonName = extractMessagingPersonName(extras)
    val sender = messagingPersonName
      ?: messages.lastOrNull { !it.sender.isNullOrBlank() }?.sender
      ?: conversationTitle
      ?: rawTitle

    val channelId = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      notification.channelId
    } else {
      null
    }

    val flags = notification.flags
    val isOngoing = sbn.isOngoing || (flags and Notification.FLAG_ONGOING_EVENT) != 0
    val isClearable = sbn.isClearable
    val isGroupSummary = (flags and Notification.FLAG_GROUP_SUMMARY) != 0
    val isSilent = resolveSilentStatus(sbn.key, notification, rankingMap)

    val contentHash = computeContentHash(
      packageName = packageName,
      title = rawTitle,
      text = text,
      bigText = bigText,
      textLines = textLines,
      subText = subText,
      summaryText = summaryText,
      conversationTitle = conversationTitle,
      sender = sender,
      channelId = channelId,
      isOngoing = isOngoing,
      isGroupSummary = isGroupSummary,
      messages = messages
    )

    return ExtractedNotificationData(
      notificationKey = sbn.key ?: "${sbn.id}|$packageName",
      packageName = packageName,
      appName = appName,
      notificationId = sbn.id,
      tag = sbn.tag,
      title = rawTitle,
      text = text,
      bigText = bigText,
      textLines = textLines,
      subText = subText,
      summaryText = summaryText,
      conversationTitle = conversationTitle,
      sender = sender,
      category = notification.category,
      channelId = channelId,
      groupKey = sbn.groupKey,
      flags = flags,
      postedAt = postedAt,
      captureTimestamp = captureTimestamp,
      isOngoing = isOngoing,
      isClearable = isClearable,
      isSilent = isSilent,
      isGroupSummary = isGroupSummary,
      messages = messages,
      contentHash = contentHash
    )
  }

  private fun resolveAppName(context: Context, packageName: String): String {
    return try {
      val pm = context.packageManager
      val appInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getApplicationInfo(packageName, PackageManager.ApplicationInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.getApplicationInfo(packageName, 0)
      }
      pm.getApplicationLabel(appInfo).toString().takeIf { it.isNotBlank() } ?: packageName
    } catch (_: Throwable) {
      packageName
    }
  }

  private fun safeCharSequence(extras: Bundle, key: String): String? {
    return try {
      val value = extras.getCharSequence(key) ?: return null
      val normalized = value.toString().trim()
      if (normalized.isEmpty()) {
        null
      } else if (normalized.length > MAX_FIELD_LENGTH) {
        normalized.substring(0, MAX_FIELD_LENGTH)
      } else {
        normalized
      }
    } catch (_: Throwable) {
      null
    }
  }

  private fun extractTextLines(extras: Bundle): String? {
    return try {
      val lines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES) ?: return null
      val joined = lines
        .take(MAX_LINE_COUNT)
        .mapNotNull { line -> line?.toString()?.trim()?.takeIf { it.isNotEmpty() } }
        .joinToString(separator = "\n")
      if (joined.isEmpty()) {
        null
      } else if (joined.length > MAX_FIELD_LENGTH) {
        joined.substring(0, MAX_FIELD_LENGTH)
      } else {
        joined
      }
    } catch (_: Throwable) {
      null
    }
  }

  private fun extractMessagingPersonName(extras: Bundle): String? {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val person = getParcelableCompat(extras, Notification.EXTRA_MESSAGING_PERSON, Person::class.java)
        person?.name?.toString()?.trim()?.takeIf { it.isNotEmpty() }
      } else {
        null
      }
    } catch (_: Throwable) {
      null
    }
  }

  private fun extractMessagingStyleMessages(
    extras: Bundle,
    fallbackTimestamp: Long
  ): List<ExtractedMessage> {
    val result = mutableListOf<ExtractedMessage>()

    try {
      val rawMessages = getParcelableArrayCompat(extras, Notification.EXTRA_MESSAGES)
      if (rawMessages != null) {
        for (item in rawMessages) {
          val bundle = item as? Bundle ?: continue
          val messageText = bundle.getCharSequence("text")?.toString()?.trim()
          if (messageText.isNullOrEmpty()) {
            continue
          }
          val boundedText = if (messageText.length > MAX_FIELD_LENGTH) {
            messageText.substring(0, MAX_FIELD_LENGTH)
          } else {
            messageText
          }

          var senderName: String? = null
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val senderPerson = getParcelableCompat(bundle, "sender_person", Person::class.java)
            senderName = senderPerson?.name?.toString()?.trim()?.takeIf { it.isNotEmpty() }
          }
          if (senderName == null) {
            senderName = bundle.getCharSequence("sender")?.toString()?.trim()?.takeIf { it.isNotEmpty() }
          }

          val timestamp = bundle.getLong("time", fallbackTimestamp)
            .takeIf { it > 0L } ?: fallbackTimestamp

          result.add(
            ExtractedMessage(
              sender = senderName,
              messageText = boundedText,
              messageTimestamp = timestamp
            )
          )
        }
      }
    } catch (_: Throwable) {
      // Defensive: some OEM apps place non-Bundle parcelables in extras
    }

    return result
  }

  private fun resolveSilentStatus(
    key: String?,
    notification: Notification,
    rankingMap: RankingMap?
  ): Boolean {
    try {
      if (key != null && rankingMap != null) {
        val ranking = Ranking()
        if (rankingMap.getRanking(key, ranking)) {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = ranking.channel
            if (channel != null && channel.importance <= NotificationManager.IMPORTANCE_LOW) {
              return true
            }
          }
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            if (ranking.importance <= NotificationManager.IMPORTANCE_LOW) {
              return true
            }
          }
        }
      }

      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        @Suppress("DEPRECATION")
        val noSound = notification.sound == null
        @Suppress("DEPRECATION")
        val noVibrate = notification.vibrate == null
        @Suppress("DEPRECATION")
        val noDefaults = notification.defaults == 0
        if (noSound && noVibrate && noDefaults) {
          return true
        }
      }
    } catch (_: Throwable) {
      return false
    }
    return false
  }

  private fun computeContentHash(
    packageName: String,
    title: String?,
    text: String?,
    bigText: String?,
    textLines: String?,
    subText: String?,
    summaryText: String?,
    conversationTitle: String?,
    sender: String?,
    channelId: String?,
    isOngoing: Boolean,
    isGroupSummary: Boolean,
    messages: List<ExtractedMessage>
  ): String {
    val digest = MessageDigest.getInstance("SHA-256")
    val parts = listOf(
      packageName,
      title.orEmpty(),
      text.orEmpty(),
      bigText.orEmpty(),
      textLines.orEmpty(),
      subText.orEmpty(),
      summaryText.orEmpty(),
      conversationTitle.orEmpty(),
      sender.orEmpty(),
      channelId.orEmpty(),
      isOngoing.toString(),
      isGroupSummary.toString(),
      messages.joinToString("|") { "${it.sender.orEmpty()}:${it.messageText}:${it.messageTimestamp}" }
    )
    val bytes = digest.digest(parts.joinToString("\u0001").toByteArray(Charsets.UTF_8))
    return bytes.joinToString("") { "%02x".format(it) }
  }

  private fun <T : Parcelable> getParcelableCompat(
    bundle: Bundle,
    key: String,
    clazz: Class<T>
  ): T? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      bundle.getParcelable(key, clazz)
    } else {
      @Suppress("DEPRECATION")
      bundle.getParcelable(key) as? T
    }
  }

  private fun getParcelableArrayCompat(bundle: Bundle, key: String): Array<Parcelable>? {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      bundle.getParcelableArray(key, Parcelable::class.java)
    } else {
      @Suppress("DEPRECATION")
      bundle.getParcelableArray(key)
    }
  }
}

