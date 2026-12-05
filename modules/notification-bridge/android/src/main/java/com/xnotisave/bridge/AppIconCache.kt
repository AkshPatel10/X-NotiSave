package com.xnotisave.bridge

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.util.Base64
import android.util.LruCache
import java.io.ByteArrayOutputStream

object AppIconCache {
  private const val ICON_SIZE_PX = 64
  private val cache = LruCache<String, String>(128)

  fun getIconDataUri(context: Context, packageName: String): String? {
    cache.get(packageName)?.let { return it }

    return try {
      val drawable = context.packageManager.getApplicationIcon(packageName)
      val bitmap = drawableToBitmap(drawable)
      val stream = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 90, stream)
      val encoded = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
      val dataUri = "data:image/png;base64,$encoded"
      cache.put(packageName, dataUri)
      dataUri
    } catch (_: Throwable) {
      null
    }
  }

  private fun drawableToBitmap(drawable: Drawable): Bitmap {
    if (drawable is BitmapDrawable && drawable.bitmap != null) {
      val bmp = drawable.bitmap
      if (bmp.width == ICON_SIZE_PX && bmp.height == ICON_SIZE_PX) {
        return bmp
      }
      return Bitmap.createScaledBitmap(bmp, ICON_SIZE_PX, ICON_SIZE_PX, true)
    }

    val bitmap = Bitmap.createBitmap(ICON_SIZE_PX, ICON_SIZE_PX, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    drawable.setBounds(0, 0, canvas.width, canvas.height)
    drawable.draw(canvas)
    return bitmap
  }
}

