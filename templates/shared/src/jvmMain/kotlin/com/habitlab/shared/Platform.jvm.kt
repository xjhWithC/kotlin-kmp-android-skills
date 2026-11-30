package com.habitlab.shared

import java.io.File

actual fun platformName(): String = "JVM"

actual fun platformStoreHint(): String = "File(habitlab-store)"

/**
 * JVM 侧实现：一个 key 一个文件。
 * 意义在于——同一份 commonMain 的 HabitRepository/Domain 在 PC 上就能被单测覆盖，
 * 不需要开模拟器、不需要 Robolectric。
 */
class FileStore(private val dir: File) : KeyValueStore {

    override fun read(key: String): String? {
        val f = File(dir, "$key.json")
        return if (f.exists()) f.readText() else null
    }

    override fun write(key: String, value: String) {
        dir.mkdirs()
        File(dir, "$key.json").writeText(value)
    }
}
