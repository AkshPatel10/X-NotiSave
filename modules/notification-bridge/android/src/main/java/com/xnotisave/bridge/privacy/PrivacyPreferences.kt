package com.xnotisave.bridge.privacy

import android.content.Context
import android.content.SharedPreferences

/**
 * Stores non-sensitive user privacy preferences only.
 * Encryption keys are NEVER stored here (see DatabaseKeyManager + Android Keystore).
 */
object PrivacyPreferences {
  private const val PREFS_NAME = "xnotisave_privacy_prefs"
  private const val KEY_RETENTION_DAYS = "retention_days"
  private const val KEY_REDACT_OTP_UI = "redact_otp_ui"
  private const val KEY_HIDE_SENSITIVE_PREVIEWS = "hide_sensitive_previews"
  private const val KEY_BIOMETRIC_LOCK = "biometric_lock_enabled"
  private const val KEY_LAST_RETENTION_CLEANUP_AT = "last_retention_cleanup_at"
  private const val KEY_ONBOARDING_COMPLETED = "onboarding_completed"

  val ALLOWED_RETENTION_DAYS = setOf(0, 7, 30, 90, 180)

  private fun prefs(context: Context): SharedPreferences {
    return context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
  }

  fun getRetentionDays(context: Context): Int {
    val value = prefs(context).getInt(KEY_RETENTION_DAYS, 0)
    return if (value in ALLOWED_RETENTION_DAYS) value else 0
  }

  fun setRetentionDays(context: Context, days: Int) {
    val normalized = if (days in ALLOWED_RETENTION_DAYS) days else 0
    prefs(context).edit().putInt(KEY_RETENTION_DAYS, normalized).apply()
  }

  fun isRedactOtpInUi(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_REDACT_OTP_UI, false)
  }

  fun setRedactOtpInUi(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_REDACT_OTP_UI, enabled).apply()
  }

  fun isHideSensitivePreviews(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_HIDE_SENSITIVE_PREVIEWS, false)
  }

  fun setHideSensitivePreviews(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_HIDE_SENSITIVE_PREVIEWS, enabled).apply()
  }

  fun isBiometricLockEnabled(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_BIOMETRIC_LOCK, false)
  }

  fun setBiometricLockEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_BIOMETRIC_LOCK, enabled).apply()
  }

  fun getLastRetentionCleanupAt(context: Context): Long {
    return prefs(context).getLong(KEY_LAST_RETENTION_CLEANUP_AT, 0L)
  }

  fun setLastRetentionCleanupAt(context: Context, timestampMs: Long) {
    prefs(context).edit().putLong(KEY_LAST_RETENTION_CLEANUP_AT, timestampMs).apply()
  }

  fun isOnboardingCompleted(context: Context): Boolean {
    return prefs(context).getBoolean(KEY_ONBOARDING_COMPLETED, false)
  }

  fun setOnboardingCompleted(context: Context, completed: Boolean) {
    prefs(context).edit().putBoolean(KEY_ONBOARDING_COMPLETED, completed).apply()
  }
}

