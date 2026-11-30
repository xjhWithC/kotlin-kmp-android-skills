# KMP 结构：模块怎么切、平台差异放哪

## 一、为什么不是"一个模块包打天下"

KMP 的价值只有一个：**同一份逻辑被多个平台消费，且能在 PC 上测**。
如果所有代码都堆在一个 Android 模块里，你得到的只是"用 Kotlin 写的安卓"，不是 KMP。

最小可用的切法就是三个模块：

```
shared/       逻辑（commonMain）+ 平台实现（androidMain / jvmMain）
composeApp/   只在 Android 上存在的壳
kotlin-tour/  纯 JVM 的学习/验证程序（可选，但很有用）
```

## 二、sourceSet 布局

```
shared/src/
├─ commonMain/kotlin/…/Domain.kt      纯函数（禁用 android.* / java.*）
├─ commonMain/kotlin/…/Storage.kt     接口 + Serialization
├─ commonMain/kotlin/…/Platform.kt    expect 声明
├─ androidMain/kotlin/…/Platform.android.kt   actual + SharedPreferences
├─ jvmMain/kotlin/…/Platform.jvm.kt           actual + 文件
├─ commonTest/kotlin/…/DomainTest.kt          领域用例（两 target 都跑）
└─ jvmTest/kotlin/…/FileStoreTest.kt         持久化往返（只有 JVM 能跑）
```

构建脚本要让两个 target 都存在：

```kotlin
kotlin {
    androidTarget { compilerOptions { jvmTarget.set(JvmTarget.JVM_17) } }
    jvm()
    sourceSets {
        commonMain.dependencies {
            api("org.jetbrains.kotlinx:kotlinx-datetime:0.6.2")
            implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.8.1")
        }
        commonTest.dependencies { implementation(kotlin("test")) }
    }
}
```

## 三、expect/actual 还是接口注入？

| 场景 | 用什么 | 理由 |
|---|---|---|
| 需要一个平台常量/轻能力（平台名、版本号） | `expect fun` | 编译期强制每个 target 都实现，成本最低 |
| 需要一个可替换、可 mock 的能力（存储、网络、时钟） | **接口 + 构造注入** | 可测性好；测试里塞假实现即可，不用搞 expect 测试替身 |
| 需要平台 UI 组件 | 不放进 `shared` | 壳层的事 |

本技能的存储就是**接口注入**：

```kotlin
// commonMain
interface KeyValueStore { fun read(key: String): String?; fun write(key: String, value: String) }

class HabitRepository(private val store: KeyValueStore) { … }

// androidMain
class PrefsStore(context: Context) : KeyValueStore { … }

// jvmMain
class FileStore(private val dir: File) : KeyValueStore { … }
```

`HabitRepository` 因此**完全不需要**知道自己是跑在手机上还是 PC 上——这就是能被 `jvmTest` 覆盖的原因。

## 四、commonMain 的三条禁令

1. 禁 `import android.*`（编译期就会红）
2. 禁 `java.*`（JVM 有、Native/JS 没有；`java.time` 是最常见的误用）
3. 禁可变全局状态（多实例/多线程下会出玄学）

自查：

```bash
grep -rn "^import java\.\|^import android\." shared/src/commonMain && echo "违规" || echo "干净"
```

## 五、序列化：让 JSON 与别的端对齐

```kotlin
@Serializable
enum class ColorKey(val wire: String) {
    @SerialName("blue") BLUE("blue"),
    ...
}
```

`@SerialName` 是为了让 Kotlin 的枚举常量名（`BLUE`）与别端/存储里的（`blue`）解耦。**不要**让存储格式跟随语言的命名习惯——那样另一端就得写映射。

## 六、当你想加第三个 target（iOS / JS / Native）

顺序：

1. 先在 `build.gradle.kts` 加 target，把它需要的 `actual` 补上
2. `./gradlew :shared:compileKotlinIosSimulatorArm64`（或对应任务）验证**只编译共享层**
3. 再接壳工程

判据：共享层能单独编过，才说明你的分层是真的可移植。若一加 target 就要改 `commonMain` 的逻辑，说明平台细节漏进来了。

## 七、什么时候不该用 KMP

- 只有 Android 一个端，且短期不会变 → KMP 只是多一层构建复杂度
- 逻辑几乎都在 UI 里（纯展示型 App）→ 直接 Compose 更省
- 需要大量平台 API（相机/蓝牙/推送）→ 桥的成本可能高于收益

**判断标准**：共享层能不能被"非 Android 的消费者"（JVM 单测、桌面端、服务端）真正用上。用不上就别分。
