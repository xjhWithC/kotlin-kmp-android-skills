package com.habitlab.shared

import android.content.Context

actual fun platformName(): String = "Android"

actual fun platformStoreHint(): String = "SharedPreferences(habitlab)"

/** Android 侧实现：SharedPreferences（同步读写） */
class PrefsStore(context: Context) : KeyValueStore {

    private val prefs =
        context.applicationContext.getSharedPreferences("habitlab", Context.MODE_PRIVATE)

    override fun read(key: String): String? = prefs.getString(key, null)

    override fun write(key: String, value: String) {
        // 不用 apply()：它没有返回值，写盘失败会被静默吞掉（硬规则 5 要求失败可见）。
        // commit() 同步落盘并返回是否成功，失败就抛出去让上层写进 state。
        check(prefs.edit().putString(key, value).commit()) { "SharedPreferences 写入失败：$key" }
    }
}
