# 测试与门禁（KMP 版）

## 一、四层，KMP 的独特价值在第二层

```
⓪ 共享层可移植性  check_all 前置步（扫 commonMain）  → 无平台专属 import
① token 对账      tokens.mjs --check              → 样式契约没漂
② 共享层单测      :shared:jvmTest（PC 上跑）       → 领域规则对
③ 壳层编译        :composeApp:compileDebugKotlin  → Compose/API 用对
④ 设备自证        启动 + 文案 + 截图                → 真的装得上、显示对
```

第 ② 层是 KMP 的核心收益：**不开模拟器、不用 Robolectric**，几秒钟跑完领域规则。

但要分清它证不了什么：**`jvmTest` 绿 ≠ 可移植**。JVM target 有 `java.*`，`import java.time.*` 照样编译、照样测试通过，
直到你加第三个非 JVM target 才一次性炸 —— 所以"这层跑不起来说明平台 API 漏了"是错的推断（漏了它反而更容易绿）。
"平台 API 没漏进 commonMain"要靠 ⓪ 那道静态扫描来证；`jvmTest` 只证"领域逻辑跑得起来"。

## 二、共享层怎么测

```kotlin
class DomainTest {
    private val today = "2026-11-21"          // 固定，绝不依赖系统时钟
    private val habits = Domain.seed(today)

    @Test fun streakFourStates() {
        assertEquals(6, Domain.streak(byId("h_early"), today))
        assertEquals(1, Domain.streak(byId("h_read"), today))
        assertEquals(3, Domain.streak(byId("h_run"), today))    // 昨天有、今天没有 → 不清零
        assertEquals(0, Domain.streak(byId("h_meditate"), today))
    }
}
```

必须覆盖的边界：跨月 / 跨年 / 闰年 / 空集合 / "昨天有今天没有" / 幂等（重复操作不产生重复数据）。

`commonTest` 会被**每个 target** 各跑一遍（本例是 `jvmTest` 与 `androidUnitTest`）。写 KMP 的额外收益：同一份断言在两个平台实现上都被验证。

## 三、持久化怎么测（只在 JVM）

`FileStore` 在 `jvmMain`，因此可以用临时目录验证"存 → 新实例读回"：

```kotlin
@Test fun saveThenLoadRoundTrips() {
    val dir = createTempDirectory("app").toFile()
    HabitRepository(FileStore(dir)).save(Domain.seed("2026-11-21"))
    assertEquals(Domain.seed("2026-11-21"), HabitRepository(FileStore(dir)).load())
}
```

这条用例替代了大部分"上机点一遍"的工作量，且能进 CI。

## 四、跨实现对账（如果还有一份 RN / 服务端实现）

两边各打一行向量，门禁逐字符比：

```kotlin
@Test fun parityVector() {
    val parts = habits.map { "${it.id}=${Domain.streak(it, today)}" } + listOf("done=$done", "best=$best")
    println("PARITY::" + parts.joinToString(";"))
}
```

Gradle 默认不显示 test 的 stdout，所以从 XML 里取：

```
shared/build/test-results/jvmTest/TEST-*.xml → <system-out><![CDATA[PARITY::...]]>
```

RN 侧 `console.log` 会进 stderr —— 抓的时候两路都要收。

## 五、设备断言：Compose 的两个陷阱

| 现象 | 原因 | 处理 |
|---|---|---|
| 断言里读不到占位符 | `decorationBox` 的占位符不进无障碍树 | **补语义**（`contentDescription`），再让断言同时认 `text` 与 `content-desc` |
| 断言里多了一堆节点 | Compose 把子节点合并进父节点语义 | 断言只针对"用户能读到的文案"，不要断言节点数量。`device.mjs` 因此**默认按子串匹配**（要严格相等加 `--expect-exact`）；用完全相等会把合并节点里的文案误判成缺失 |

```bash
node scripts/gates/device.mjs \
  --pkg com.example.myapp.compose \
  --component com.example.myapp.compose/com.example.myapp.app.MainActivity \
  --expect "今日完成|2/4|连续 6 天" --shot ./shots/home.png
```

## 六、门禁脚本的写法要求

1. 一条命令跑完：`node scripts/gates/check_all.mjs --project .`
2. 失败要指到文件/任务名（Gradle 的根因在第一条 `* What went wrong`）
3. 有阳性对照（改坏一次，确认会红）
4. 不做"假跳过"：缺环境要 FAIL 或明确 WARN

## 七、阳性对照怎么做

```bash
# 1) 先全绿
node scripts/gates/check_all.mjs --project .

# 2) 故意把 streak 的"昨天起算"分支删掉
#    jvmTest 必须红，且红在 streakFourStates

# 3) 复原，再故意改 design/tokens.json 的一个色值
#    token 对账必须红

# 4) 复原，再删掉输入框的 contentDescription
#    设备断言必须红
```

三条都能复现，才说明三层门禁真的接上了。

## 八、CI 建议

```yaml
- node scripts/doctor.mjs --strict
- node scripts/gates/check_all.mjs --project .          # ①②③
# ④ 需要模拟器，放夜间任务或发布前手工跑
```

**不要在 CI 里跑 `--device`**：模拟器冷启动 1-2 分钟，代价高于收益；把设备自证留给"发布前"。

## 九、豁免登记

任何绕过门禁的操作（关 lint、跳测试、`-x` 排除任务）都要登记：理由 / 到期触发条件 / 批准人。
**禁止为过检查改检查**：把断言从 `6` 改成 `1`，比没有断言更危险——后来的人会以为那里是安全的。
