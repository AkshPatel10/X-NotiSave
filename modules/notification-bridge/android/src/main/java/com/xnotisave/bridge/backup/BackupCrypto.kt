package com.xnotisave.bridge.backup

import android.util.Base64
import org.json.JSONObject
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

object BackupCrypto {
  const val KDF_ALGORITHM = "PBKDF2WithHmacSHA256"
  const val CIPHER_ALGORITHM = "AES/GCM/NoPadding"
  const val DEFAULT_ITERATIONS = 120_000
  private const val KEY_LENGTH_BITS = 256
  private const val SALT_BYTES = 16
  private const val IV_BYTES = 12
  private const val GCM_TAG_BITS = 128

  fun encryptJsonWithPassword(
    plaintextJson: String,
    password: String,
    exportedAt: Long = System.currentTimeMillis()
  ): JSONObject {
    require(password.length >= 6) { "Backup password must be at least 6 characters." }

    val random = SecureRandom()
    val salt = ByteArray(SALT_BYTES).also { random.nextBytes(it) }
    val iv = ByteArray(IV_BYTES).also { random.nextBytes(it) }

    val key = deriveKey(password.toCharArray(), salt, DEFAULT_ITERATIONS)
    val cipher = Cipher.getInstance(CIPHER_ALGORITHM)
    cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
    val ciphertext = cipher.doFinal(plaintextJson.toByteArray(Charsets.UTF_8))

    return JSONObject()
      .put("app", "X NotiSave")
      .put("packageName", "com.xnotisave.app")
      .put("formatVersion", 1)
      .put("encrypted", true)
      .put("kdf", KDF_ALGORITHM)
      .put("iterations", DEFAULT_ITERATIONS)
      .put("cipher", CIPHER_ALGORITHM)
      .put("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
      .put("iv", Base64.encodeToString(iv, Base64.NO_WRAP))
      .put("ciphertext", Base64.encodeToString(ciphertext, Base64.NO_WRAP))
      .put("exportedAt", exportedAt)
  }

  fun decryptEnvelope(envelope: JSONObject, password: String): String {
    val kdf = envelope.optString("kdf")
    val cipherName = envelope.optString("cipher")
    val iterations = envelope.optInt("iterations", DEFAULT_ITERATIONS)
    require(kdf == KDF_ALGORITHM) { "Unsupported backup KDF: $kdf" }
    require(cipherName == CIPHER_ALGORITHM) { "Unsupported backup cipher: $cipherName" }
    require(iterations in 10_000..1_000_000) { "Invalid PBKDF2 iteration count." }

    val salt = Base64.decode(envelope.getString("salt"), Base64.NO_WRAP)
    val iv = Base64.decode(envelope.getString("iv"), Base64.NO_WRAP)
    val ciphertext = Base64.decode(envelope.getString("ciphertext"), Base64.NO_WRAP)

    val key = deriveKey(password.toCharArray(), salt, iterations)
    val cipher = Cipher.getInstance(CIPHER_ALGORITHM)
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
    val plaintextBytes = cipher.doFinal(ciphertext)
    return String(plaintextBytes, Charsets.UTF_8)
  }

  private fun deriveKey(
    password: CharArray,
    salt: ByteArray,
    iterations: Int
  ): SecretKeySpec {
    val spec = PBEKeySpec(password, salt, iterations, KEY_LENGTH_BITS)
    return try {
      val factory = SecretKeyFactory.getInstance(KDF_ALGORITHM)
      val keyBytes = factory.generateSecret(spec).encoded
      SecretKeySpec(keyBytes, "AES")
    } finally {
      spec.clearPassword()
    }
  }
}

