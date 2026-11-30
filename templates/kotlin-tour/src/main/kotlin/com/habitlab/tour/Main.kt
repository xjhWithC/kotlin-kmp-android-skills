@file:OptIn(ExperimentalStdlibApi::class)

package com.habitlab.tour

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlin.properties.Delegates
import kotlin.properties.ReadOnlyProperty
import kotlin.reflect.KProperty

/**
 * 纯 Kotlin 语法巡礼（JVM 可执行）
 *
 * 运行： ./gradlew :kotlin-tour:run
 * 每一节都用 require(...) 自校验：只要有一条断言不成立，程序就以非 0 退出。
 * 这比"打印出来看着对"强：它同时是文档和判据。
 */

private var sectionNo = 0

private fun section(title: String, block: () -> Unit) {
    sectionNo += 1
    println("\n=== ${sectionNo.toString().padStart(2, '0')} $title ===")
    block()
    println("   ✓ 断言通过")
}

/* ------------------------------------------------------------------------- */

// 3.3 密封接口：编译器知道全部子类型，when 少写分支直接编译报错
sealed interface StreakState {
    data object Zero : StreakState
    data class Active(val days: Int) : StreakState
    data class JustReset(val lostDays: Int) : StreakState
}

// 8. value class：运行期零开销（不产生额外对象），编译期又是独立类型
@JvmInline
value class HabitId(val raw: String) {
    init {
        require(raw.isNotBlank()) { "HabitId 不能为空" }
    }
}

// 7. 自定义属性委托
class Memo<T>(private val compute: () -> T) : ReadOnlyProperty<Any?, T> {
    private var cached: T? = null
    override fun getValue(thisRef: Any?, property: KProperty<*>): T =
        cached ?: compute().also { cached = it }
}

// 9. 操作符重载 + 有序
data class Points(val value: Int) : Comparable<Points> {
    operator fun plus(other: Points) = Points(value + other.value)
    override fun compareTo(other: Points) = value.compareTo(other.value)
}

// 13. DSL：带接收者的 lambda，括号变成代码块
class HabitDsl {
    val habits = mutableListOf<String>()
    fun habit(name: String, weeklyTimes: Int = 5) {
        habits += "$name(每周 $weeklyTimes 次)"
    }
}

fun buildHabits(block: HabitDsl.() -> Unit): List<String> = HabitDsl().apply(block).habits

// 14. 型变：out 只能产出，in 只能消费
interface Producer<out T> { fun produce(): T }
interface Consumer<in T> { fun consume(item: T) }

// 4. 扩展属性必须是顶层（局部扩展属性语言层面禁止）
private val String?.safeLength: Int get() = this?.length ?: 0

// 5. 内联 + reified：运行时还能拿到类型信息
inline fun <reified T> typeName(): String = T::class.simpleName ?: "?"

fun main() {
    section("val/var、类型推断、字符串模板、区间与 when") {
        val name = "HabitLab"
        var checked = 2
        checked += 1
        val when3 = (1..7).joinToString(",") { "第${it}天" }
        val label = when (checked) {
            in 7..Int.MAX_VALUE -> "全勤"
            in 1..6 -> "进行中"
            else -> "还没开始"
        }
        println("  $name 今日打卡 $checked 次 -> $label；周期 $when3")
        require(checked == 3 && label == "进行中")
    }

    section("data class：copy / 解构 / 不可变") {
        val h = Habit("早起", 7)
        val h2 = h.copy(times = 6)
        val (n, t) = h2
        println("  $h -> $h2，解构 = ($n, $t)")
        require(h != h2 && t == 6 && h.times == 7)
    }

    section("sealed interface + 穷尽 when") {
        val states = listOf(StreakState.Zero, StreakState.Active(6), StreakState.JustReset(3))
        val text = states.map {
            when (it) { // 不写 else 也能编译：分支已被穷尽
                StreakState.Zero -> "归零"
                is StreakState.Active -> "连续 ${it.days} 天"
                is StreakState.JustReset -> "断了 ${it.lostDays} 天"
            }
        }
        println("  $text")
        require(text == listOf("归零", "连续 6 天", "断了 3 天"))
    }

    section("扩展函数 / 扩展属性 / 可空接收者") {
        fun String.zh(): String = "$this 天"
        val nothing: String? = null
        println("  6.zh() = ${"6".zh()}，null 的安全长度 = ${nothing.safeLength}")
        require("6".zh() == "6 天" && nothing.safeLength == 0)
    }

    section("高阶函数、内联与 reified") {
        fun twice(f: (Int) -> Int): (Int) -> Int = { x -> f(f(x)) }
        val inc = twice { it + 1 }
        println("  twice(inc)(5) = ${inc(5)}，typeName<List<String>>() = ${typeName<List<String>>()}")
        require(inc(5) == 7 && typeName<List<String>>() == "List")
    }

    section("作用域函数：let / run / apply / also / with") {
        val log = mutableListOf<String>()
        val out = Habit("读书", 5)
            .also { log += "also:${it.name}" }      // 返回自己，用来插桩
            .apply { }                              // 返回自己，用来配置
            .let { it.name }                        // 返回 lambda 结果
        val len = with(out) { length }
        println("  out=$out len=$len log=$log")
        require(out == "读书" && len == 2 && log.size == 1)
    }

    section("属性委托：lazy / observable / 自定义") {
        var watched = 0
        val lazyValue by lazy { 42 }
        var observed: Int by Delegates.observable(0) { _, _, _ -> watched += 1 }
        val heavy by Memo { (1..10).fold(1) { a, b -> a * b } }
        observed = 1
        observed = 2
        println("  lazy=$lazyValue observed=$observed 变更次数=$watched 首次计算=$heavy")
        require(lazyValue == 42 && watched == 2 && heavy == 3628800)
    }

    section("value class：编译期独立类型，运行期零开销") {
        val id = HabitId("h_early")
        val list = listOf(id)
        println("  $id / ${list.first().raw}")
        require(id.raw == "h_early")
    }

    section("操作符重载 + Comparable") {
        val a = Points(3)
        val b = Points(5)
        println("  a+b=${a + b}，b>a=${b > a}，maxOf=${maxOf(a, b)}")
        require(a + b == Points(8) && b > a)
    }

    section("空安全：?. ?: 与显式失败") {
        val map = mapOf("early" to 6)
        val streak = map["run"] ?: 0
        val failed = runCatching { requireNotNull(map["run"]) { "没有这个习惯" } }
        println("  streak=$streak 失败信息=${failed.exceptionOrNull()?.message}")
        require(streak == 0 && failed.isFailure)
    }

    section("协程：async 并发 + Flow 背压/取消") {
        val result = runBlocking {
            val a = async { delay(20); 3 }
            val b = async { delay(10); 4 }
            val warm = flow {
                for (i in 1..100) emit(i)
            }.map { it * 2 }.filter { it % 4 == 0 }.take(3).toList()
            withTimeout(1_000) { a.await() + b.await() } to warm
        }
        println("  并发求和=${result.first}，Flow 取前 3 个=${result.second}")
        require(result.first == 7 && result.second == listOf(4, 8, 12))
    }

    section("序列惰性 vs 集合及早求值") {
        var visited = 0
        val firstBig = (1..1_000_000).asSequence()
            .onEach { visited += 1 }
            .first { it > 10 }
        println("  第一个 >10 的数=$firstBig，只遍历了 $visited 次")
        require(firstBig == 11 && visited == 11)
    }

    section("DSL 构建器（带接收者的 lambda）") {
        val built = buildHabits {
            habit("早起", 7)
            habit("阅读")
        }
        println("  $built")
        require(built == listOf("早起(每周 7 次)", "阅读(每周 5 次)"))
    }

    section("型变 in/out") {
        val textProducer: Producer<String> = object : Producer<String> {
            override fun produce() = "文本"
        }
        // out：Producer<String> 可以当 Producer<Any> 用（只产出，安全）
        val widened: Producer<Any> = textProducer
        val anyConsumer: Consumer<Any> = object : Consumer<Any> {
            override fun consume(item: Any) = println("  消费：$item")
        }
        // in：Consumer<Any> 可以当 Consumer<String> 用（只消费，安全）
        val narrowed: Consumer<String> = anyConsumer
        narrowed.consume(widened.produce() as String)
        require(widened.produce() == "文本")
    }

    println("\n全部 ${sectionNo} 节通过 ✅")
}

data class Habit(val name: String, val times: Int)
