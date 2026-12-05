package com.xnotisave.bridge

import com.xnotisave.bridge.db.XNotiSaveDatabase
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test

class DatabaseConfigTest {
  @Test
  fun migration1To2IsRegistered() {
    assertEquals(1, XNotiSaveDatabase.MIGRATION_1_2.startVersion)
    assertEquals(2, XNotiSaveDatabase.MIGRATION_1_2.endVersion)
    assertNotNull(XNotiSaveDatabase.DATABASE_NAME)
  }
}

