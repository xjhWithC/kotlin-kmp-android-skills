package com.habitlab.shared

import android.content.Context

actual fun platformName(): String = "Android"

actual fun platformStoreHint(): String = "SharedPreferences(habitlab)"

/** Android 侧实现：SharedPreferences（同步读写，写入用 apply 异步落盘） */
class PrefsStore(context: Context) : KeyValueStore {

    private val prefs =
        context.applicationContext.getSharedPreferences("habitlab", Context.MODE_PRIVATE)

    override fun read(key: String): String? = prefs.getString(key, null)

    override fun write(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }
}
