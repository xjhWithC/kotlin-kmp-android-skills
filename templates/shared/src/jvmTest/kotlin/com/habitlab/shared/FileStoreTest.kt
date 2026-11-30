package com.habitlab.shared

import kotlin.io.path.createTempDirectory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull

/** 纯 JVM 上验证「持久化往返」——这就是 KMP 的好处：不开模拟器也能测共享层 */
class FileStoreTest {

    private val dir = createTempDirectory("habitlab").toFile()

    @Test
    fun emptyStoreReturnsNull() {
        assertNull(HabitRepository(FileStore(dir)).load())
    }

    @Test
    fun saveThenLoadRoundTrips() {
        val repo = HabitRepository(FileStore(dir))
        val today = "2026-11-21"
        val habits = Domain.seed(today)
        repo.save(habits)
        // 新实例模拟"下一次冷启动"
        assertEquals(habits, HabitRepository(FileStore(dir)).load())
    }

    @Test
    fun corruptedPayloadThrowsInsteadOfSilentlyEmpty() {
        val store = FileStore(dir)
        store.write(HabitRepository.KEY, "{not json")
        assertFailsWith<Exception> { HabitRepository(store).load() }
    }

    @Test
    fun platformNameIsJvmInThisTarget() {
        assertEquals("JVM", platformName())
    }
}
