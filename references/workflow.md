# 工作流：从空目录到能装的 KMP 安卓应用

> 命令里的路径以**技能根目录**为基准；`--project/--dir` 指向你要生成的工程。

## 0. 体检

```bash
node scripts/doctor.mjs
```

判据 **FAIL=0**。三件必须为真：JDK 17、Android SDK（platforms≥35 + build-tools + platform-tools）、网络可达 Google Maven / Maven Central / Gradle 发行版。
WARN 里两条常见但可接受：「没有 AVD」（能出包不能跑）、「JDK 21」（能用但非基线）。

## 1. 生成

```bash
node scripts/scaffold.mjs --dir ../my-app --name MyApp --pkg com.example.myapp
```

| 步 | 动作 | 判据 | 失败典型 |
|---|---|---|---|
| 1 | 复制模板（含 wrapper jar） | `settings.gradle.kts` + 三模块存在 | 磁盘空间 |
| 2 | 按 `--pkg` 改包名**与目录** | `composeApp/src/main/kotlin/<pkg 各段>/` | 包名不合法（脚本先校验） |
| 3 | keytool 生成 demo 签名 | `keystore/*.jks` 存在 | 无 keytool ⇒ 降级为无签名并提示 |
| 4 | 生成 `Tokens.kt` | `.../tokens/Tokens.kt` | `design/tokens.json` 写错 |
| 5 | `--build` 打包 | APK 存在 | 首次下载超时 |

**不要手写 `gradle/wrapper`**：wrapper 的 jar 与 properties 是配对的，只有 properties 会得到 `Could not find or load main class org.gradle.wrapper.GradleWrapperMain`。本技能把 jar 一起带（`templates/gradle/wrapper/`），并有 `assets/gradle-wrapper.jar.b64` 兜底。

## 2. 三个模块的分工（先想清楚再写）

```
shared/        纯 Kotlin，无 Android UI 依赖
 ├─ commonMain   Domain（纯函数） + Storage 接口 + expect 声明
 ├─ androidMain  actual（SharedPreferences 实现）
 ├─ jvmMain      actual（文件实现，供单测用）
 ├─ commonTest   领域规则用例（两 target 共用）
 └─ jvmTest      持久化往返用例（只有 JVM 有文件系统）
composeApp/    Android 壳：Activity + Compose UI + 装配（注入 prefs）
kotlin-tour/   纯 JVM 演示，跑 `:kotlin-tour:run` 学语法，与 App 无关
```

判据：`shared` 的 `commonMain` 里 `grep -r "android\." ` 命中 0。

## 3. 领域层：先能测，再能跑

```kotlin
// commonMain —— 纯函数，日期用 kotlinx-datetime
object Domain {
    fun streak(habit: Habit, today: String): Int { ... }
}
```

```bash
./gradlew :shared:jvmTest
```

判据：**不开模拟器**就能跑完全部领域用例。跑不起来说明你把 Android API 漏进 `commonMain` 了。

边界用例至少覆盖：跨月、跨年、闰年、空集合、"昨天有今天没有"。

## 4. UI：token 先行

```bash
node scripts/tokens.mjs --project ../my-app --pkg com.example.myapp
```

所有颜色/间距/字号来自 `Tokens.kt`。写 UI 时如果发现需要一个新的数值，先改 `design/tokens.json` 再重新生成——不允许在 Composable 里写裸值。

## 5. 跑起来

```bash
./gradlew :composeApp:assembleDebug
adb install -r composeApp/build/outputs/apk/debug/composeApp-debug.apk
adb shell am start -n com.example.myapp.compose/com.example.myapp.app.MainActivity
```

注意 `am start` 的组件名是 **applicationId/完整类名**：`namespace`（源码包）与 `applicationId`（安装包名）可以不同，写错就是 `Error type 3: Activity class does not exist`。

## 6. 设备自证

```bash
node scripts/gates/device.mjs \
  --pkg com.example.myapp.compose \
  --component com.example.myapp.compose/com.example.myapp.app.MainActivity \
  --expect "今日完成|最佳连续" --shot ./shots/home.png
```

判据三条：焦点在该包、无障碍树含全部文案、截图落盘。

## 7. 出包

```bash
./gradlew :composeApp:assembleRelease
```

判据：
- `apksigner verify` 有 Signer #1（不是 unsigned）
- `adb install -r` 成功
- 冷启动后数据还在（持久化真的落盘）

## 8. 已有工程"抽共享层"的顺序

不要一次搬完，按依赖倒序搬：

1. 纯数据模型（`data class`）
2. 纯计算（日期、聚合、格式化）→ 搬 `commonMain`，补 `commonTest`
3. 持久化：先定 `interface KeyValueStore`，Android 实现留 `androidMain`
4. 网络/JSON：`kotlinx-serialization` 进 `commonMain`
5. 最后才让 UI 依赖 `shared`（此时 UI 只调接口）

每搬一步都要能 `./gradlew :shared:jvmTest` 全绿——**搬完才跑等于没跑**。

## 9. 收尾清单

- [ ] `:shared:jvmTest` 全绿（含边界）
- [ ] `tokens --check` 无漂移
- [ ] `:composeApp:compileDebugKotlin` 通过
- [ ] 设备断言 0 缺项
- [ ] release 有签名、能装、冷启动数据在
- [ ] README 写清签名类型与 ABI 范围

## 阈值登记（哪个数字有出处、改它要凭什么）

> 用途：评审时有人问"为什么是 400 行"，答案不该是"作者觉得"。
> - **外部标准**：跟着标准走，不自行下调。
> - **经验值**：可以改，但必须在 ADR 里写清"为什么现在要改、改完哪个场景会变差"。
> - **禁止**：为了过门禁把经验值调松——那是把判据变成装饰（见硬规则里"禁为过检查改检查"）。

| 阈值 | 值 | 出处 | 类型 |
|---|---|---|---|
| AGP 支持的 compileSdk 上限 | API 35（AGP 8.9） | Android Gradle Plugin 官方兼容矩阵 | 外部标准 |
| Play 的 targetSdk 要求 | ≥36（2026-08-31 起） | Google Play 政策 | 外部标准 |
| KGP ↔ Gradle/AGP 兼容区间 | Kotlin 2.1.20 → Gradle ≤8.12.1 / AGP ≤8.7.2 | Kotlin 官方兼容矩阵（本包钉的 8.14.3/8.9.3 属"可用但未 fully supported"） | 外部标准 |
| SKILL.md 常驻预算 | 5200 tokens | 本包自定义（官方建议 1500–5000） | 经验值 |

注意：前三行会随官方矩阵变化，升级前先回查官方文档，别照抄本表当永久事实。