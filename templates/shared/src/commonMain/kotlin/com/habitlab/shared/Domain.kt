package com.habitlab.shared

import kotlinx.datetime.Clock
import kotlinx.datetime.DatePeriod
import kotlinx.datetime.DayOfWeek
import kotlinx.datetime.LocalDate
import kotlinx.datetime.TimeZone
import kotlinx.datetime.plus
import kotlinx.datetime.todayIn
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/**
 * HabitLab 领域层（KMP commonMain，Android 与 JVM 共用同一份字节码级实现）
 *
 * 规格真源：design/domain-spec.md
 * 与 RN 侧 `habitlab-rn/src/domain/habits.ts` 是同一套规则的两个实现，
 * 两侧的数字由 tools/check_parity.mjs 对账（用例表完全相同）。
 */

/** 习惯配色：用 enum 拿到类型安全，同时用 @SerialName 保持与 RN 侧的 JSON 完全一致 */
@Serializable
enum class ColorKey(val wire: String) {
    @SerialName("blue") BLUE("blue"),
    @SerialName("green") GREEN("green"),
    @SerialName("orange") ORANGE("orange"),
    @SerialName("purple") PURPLE("purple"),
    @SerialName("amber") AMBER("amber"),
}

@Serializable
data class Habit(
    val id: String,
    val name: String,
    val colorKey: ColorKey,
    val targetPerWeek: Int,
    /** 'YYYY-MM-DD'，集合语义（无序去重） */
    val checkins: List<String> = emptyList(),
)

data class Summary(
    val doneToday: Int,
    val total: Int,
    val bestStreak: Int,
)

object Domain {

    fun today(): String = todayIso()

    fun todayIso(): String =
        isoOf(Clock.System.todayIn(TimeZone.currentSystemDefault()))

    fun isoOf(date: LocalDate): String = date.toString()

    fun parse(iso: String): LocalDate = LocalDate.parse(iso)

    /** 按日历加天数（LocalDate 自带日历语义，不存在夏令时缺口） */
    fun addDays(iso: String, delta: Int): String =
        parse(iso).plus(DatePeriod(days = delta)).toString()

    /**
     * 连续天数：今天没打卡但昨天打了 → 从昨天起算（不清零）。
     * 见 domain-spec 3.1 的四条阳性/阴性对照。
     */
    fun streak(habit: Habit, today: String): Int {
        val set = habit.checkins.toSet()
        var cursor = when {
            set.contains(today) -> today
            set.contains(addDays(today, -1)) -> addDays(today, -1)
            else -> return 0
        }
        var n = 0
        while (set.contains(cursor)) {
            n += 1
            cursor = addDays(cursor, -1)
        }
        return n
    }

    /** 近 7 日，时间升序：T-6 … T（最右 = 今天） */
    fun weekWindow(today: String): List<String> = (-6..0).map { addDays(today, it) }

    fun summary(habits: List<Habit>, today: String): Summary = Summary(
        doneToday = habits.count { it.checkins.contains(today) },
        total = habits.size,
        bestStreak = habits.maxOfOrNull { streak(it, today) } ?: 0,
    )

    /** 切换打卡：返回新对象（不可变） */
    fun toggle(habit: Habit, today: String): Habit {
        val next = if (habit.checkins.contains(today)) {
            habit.checkins.filter { it != today }
        } else {
            habit.checkins + today
        }
        return habit.copy(checkins = next.distinct().sorted())
    }

    /** 种子数据：与 domain-spec 第 2 节逐行对应 */
    fun seed(today: String): List<Habit> {
        fun d(n: Int) = addDays(today, -n)
        return listOf(
            Habit("h_early", "早起 6:30", ColorKey.BLUE, 7, listOf(d(0), d(1), d(2), d(3), d(4), d(5)).sorted()),
            Habit("h_read", "阅读 20 分钟", ColorKey.GREEN, 5, listOf(d(0), d(2), d(4)).sorted()),
            Habit("h_run", "跑步 3 公里", ColorKey.ORANGE, 3, listOf(d(1), d(2), d(3)).sorted()),
            Habit("h_meditate", "冥想 10 分钟", ColorKey.PURPLE, 4, listOf(d(6)).sorted()),
        )
    }

    /** "3月8日"（不带前导零） */
    fun prettyDate(iso: String): String {
        val d = parse(iso)
        return "${d.monthNumber}月${d.dayOfMonth}日"
    }

    /** 周几标签：周一..周日 = 一..日 */
    fun weekdayLabel(iso: String): String = when (parse(iso).dayOfWeek) {
        DayOfWeek.MONDAY -> "一"
        DayOfWeek.TUESDAY -> "二"
        DayOfWeek.WEDNESDAY -> "三"
        DayOfWeek.THURSDAY -> "四"
        DayOfWeek.FRIDAY -> "五"
        DayOfWeek.SATURDAY -> "六"
        DayOfWeek.SUNDAY -> "日"
    }
}
