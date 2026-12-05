package com.xnotisave.bridge

import com.xnotisave.bridge.backup.BackupCrypto
import com.xnotisave.bridge.backup.BackupManager
import org.junit.Assert.assertEquals
import org.junit.Test

class BackupCryptoTest {
  @Test
  fun backupFormatAndCryptoConstantsAreConfigured() {
    assertEquals(1, BackupManager.SUPPORTED_FORMAT_VERSION)
    assertEquals("PBKDF2WithHmacSHA256", BackupCrypto.KDF_ALGORITHM)
    assertEquals("AES/GCM/NoPadding", BackupCrypto.CIPHER_ALGORITHM)
    assertEquals(120_000, BackupCrypto.DEFAULT_ITERATIONS)
  }

  @Test(expected = IllegalArgumentException::class)
  fun rejectsShortBackupPassword() {
    BackupCrypto.encryptJsonWithPassword("{}", "12345")
  }
}

