package com.habitlab.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * 持久化：commonMain 只认接口，平台侧注入实现（Android = SharedPreferences，JVM = 文件）。
 * 这是 KMP 里比 expect/actual 更稳的一招：逻辑留在公共层，平台差异靠依赖注入。
 */
interface KeyValueStore {
    fun read(key: String): String?
    fun write(key: String, value: String)
}

@Serializable
private data class StatePayload(
    val version: Int = HabitRepository.VERSION,
    val habits: List<Habit> = emptyList(),
)

class HabitRepository(private val store: KeyValueStore) {

    companion object {
        const val KEY = "habitlab.state.v1"
        const val VERSION = 1
    }

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    /** 无数据 → null（触发种子）；有数据 → 列表；损坏 → 抛异常（不让坏数据静默变空） */
    fun load(): List<Habit>? {
        val text = store.read(KEY) ?: return null
        val payload = json.decodeFromString(StatePayload.serializer(), text)
        check(payload.version == VERSION) { "存储格式不符（version=${payload.version}）" }
        return payload.habits
    }

    fun save(habits: List<Habit>) {
        store.write(KEY, json.encodeToString(StatePayload.serializer(), StatePayload(VERSION, habits)))
    }
}
