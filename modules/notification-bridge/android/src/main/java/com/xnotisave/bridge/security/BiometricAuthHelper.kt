package com.xnotisave.bridge.security

import android.app.Activity
import android.content.Context
import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity

data class BiometricAvailability(
  val available: Boolean,
  val statusCode: Int,
  val reason: String
)

object BiometricAuthHelper {
  fun checkAvailability(context: Context): BiometricAvailability {
    val manager = BiometricManager.from(context)
    val authenticators = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      BiometricManager.Authenticators.BIOMETRIC_STRONG or
        BiometricManager.Authenticators.BIOMETRIC_WEAK or
        BiometricManager.Authenticators.DEVICE_CREDENTIAL
    } else {
      BiometricManager.Authenticators.BIOMETRIC_WEAK or
        BiometricManager.Authenticators.DEVICE_CREDENTIAL
    }

    val result = manager.canAuthenticate(authenticators)
    return when (result) {
      BiometricManager.BIOMETRIC_SUCCESS -> BiometricAvailability(
        available = true,
        statusCode = result,
        reason = "Biometric or device credential lock is available."
      )
      BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> BiometricAvailability(
        available = false,
        statusCode = result,
        reason = "No fingerprint, face, or screen lock credential enrolled on this device."
      )
      BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> BiometricAvailability(
        available = false,
        statusCode = result,
        reason = "No compatible biometric or credential hardware found."
      )
      BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE -> BiometricAvailability(
        available = false,
        statusCode = result,
        reason = "Biometric hardware is temporarily unavailable."
      )
      else -> BiometricAvailability(
        available = false,
        statusCode = result,
        reason = "Device authentication is unavailable (code $result)."
      )
    }
  }

  fun authenticate(
    activity: Activity?,
    title: String,
    subtitle: String,
    onResult: (authenticated: Boolean, errorMessage: String?) -> Unit
  ) {
    val fragmentActivity = activity as? FragmentActivity
    if (fragmentActivity == null) {
      onResult(false, "Biometric prompt requires an active foreground activity.")
      return
    }

    fragmentActivity.runOnUiThread {
      try {
        val executor = ContextCompat.getMainExecutor(fragmentActivity)
        val prompt = BiometricPrompt(
          fragmentActivity,
          executor,
          object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
              super.onAuthenticationSucceeded(result)
              onResult(true, null)
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
              super.onAuthenticationError(errorCode, errString)
              onResult(false, errString.toString())
            }

            override fun onAuthenticationFailed() {
              super.onAuthenticationFailed()
              // Prompt stays open for retry until cancelled or locked out
            }
          }
        )

        val promptBuilder = BiometricPrompt.PromptInfo.Builder()
          .setTitle(title)
          .setSubtitle(subtitle)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          promptBuilder.setAllowedAuthenticators(
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
              BiometricManager.Authenticators.BIOMETRIC_WEAK or
              BiometricManager.Authenticators.DEVICE_CREDENTIAL
          )
        } else {
          @Suppress("DEPRECATION")
          promptBuilder.setDeviceCredentialAllowed(true)
        }

        prompt.authenticate(promptBuilder.build())
      } catch (t: Throwable) {
        onResult(false, t.message ?: "Unable to show device authentication prompt.")
      }
    }
  }
}

