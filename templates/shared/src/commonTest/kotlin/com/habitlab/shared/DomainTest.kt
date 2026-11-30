package com.habitlab.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotSame
import kotlin.test.assertTrue

/**
 * 与 RN 侧 __tests__/domain.test.ts 使用同一张用例表（design/domain-spec.md 第 3 节）。
 * 任何一侧改了规则而另一侧没改 —— 这里或那边的数字就会对不上。
 */
class DomainTest {

    private val today = "2026-11-21"
    private val habits = Domain.seed(today)
    private fun byId(id: String) = habits.first { it.id == id }

    @Test
    fun addDaysCrossesMonthYearAndLeapDay() {
        assertEquals("2026-02-28", Domain.addDays("2026-03-01", -1))
        assertEquals("2025-12-31", Domain.addDays("2026-01-01", -1))
        assertEquals("2028-02-29", Domain.addDays("2028-03-01", -1))
        assertEquals(today, Domain.addDays(today, 0))
    }

    @Test
    fun streakFourStates() {
        // 今天命中且连续
        assertEquals(6, Domain.streak(byId("h_early"), today))
        // 今天命中但昨天断
        assertEquals(1, Domain.streak(byId("h_read"), today))
        // 今天没打、昨天打了 → 不清零
        assertEquals(3, Domain.streak(byId("h_run"), today))
        // 今天与昨天都没打 → 0（阴性对照）
        assertEquals(0, Domain.streak(byId("h_meditate"), today))
        // 空打卡
        assertEquals(0, Domain.streak(byId("h_run").copy(checkins = emptyList()), today))
    }

    @Test
    fun summaryOfSeedIs2of4AndBest6() {
        assertEquals(Summary(doneToday = 2, total = 4, bestStreak = 6), Domain.summary(habits, today))
    }

    @Test
    fun weekWindowIsSevenAscendingDaysEndingToday() {
        val w = Domain.weekWindow(today)
        assertEquals(7, w.size)
        assertEquals("2026-11-15", w.first())
        assertEquals(today, w.last())
        assertEquals(w.sorted(), w)
    }

    @Test
    fun toggleIsInvolutiveAndDoesNotMutate() {
        val h = byId("h_read") // 今天已打卡
        val back = Domain.toggle(Domain.toggle(h, today), today)
        assertEquals(h.checkins, back.checkins)
        assertNotSame(h, Domain.toggle(h, today))
        val doubled = h.copy(checkins = h.checkins + today)
        val t = Domain.toggle(doubled, today)
        assertEquals(t.checkins.size, t.checkins.toSet().size, "不允许出现重复日期")
    }

    @Test
    fun labels() {
        assertEquals("3月8日", Domain.prettyDate("2026-03-08"))
        assertEquals("一", Domain.weekdayLabel("2026-11-16")) // 周一
        assertEquals("日", Domain.weekdayLabel("2026-11-22")) // 周日
    }

    @Test
    fun platformExpectActualIsResolved() {
        assertTrue(platformName().isNotBlank())
        assertTrue(platformStoreHint().isNotBlank())
    }

    /**
     * 对账向量：与 RN 侧 __tests__/parity.test.ts 打印同一行，
     * tools/check_parity.mjs 逐字符比较。
     */
    @Test
    fun parityVector() {
        val s = Domain.summary(habits, today)
        val w = Domain.weekWindow(today)
        val parts = habits.map { "${it.id}=${Domain.streak(it, today)}" } + listOf(
            "done=${s.doneToday}",
            "total=${s.total}",
            "best=${s.bestStreak}",
            "w0=${w.first()}",
            "w6=${w.last()}",
        )
        println("PARITY::" + parts.joinToString(";"))
        assertEquals("h_run=3", parts[2])
    }
}
