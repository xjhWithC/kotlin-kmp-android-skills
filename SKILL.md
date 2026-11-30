---
name: kotlin-kmp-android
description: 纯 Kotlin、Jetpack Compose 与 Kotlin Multiplatform 安卓应用从 0 到 1 的规则与工具链，含钉版基线（Kotlin 2.1.20 / AGP 8.9.3 / Gradle 8.14.3 / Compose BOM 2025.06）、自包含 gradle wrapper 的一键脚手架、commonMain 领域层与 jvmTest 免模拟器验证、Compose 无障碍语义与 insets 的实测坑。用于新建纯 Kotlin 安卓工程、把逻辑抽到 KMP 共享层、或排查 Compose 与 Gradle 构建问题。
whenToUse: 用户要用纯 Kotlin 或 Compose 做安卓应用；要把业务逻辑抽成 KMP 共享层（多端复用、PC 上跑单测）；Compose 布局、语义、insets、Gradle 版本、签名、KMP target 报错时。
version: 1.0
---

# 纯 Kotlin / Compose / KMP 安卓应用：0→1

**是什么**：与业务无关的规则 + 可执行工具。给一个包名，生成一个**能编译、能跑共享层单测、能装**的 KMP 工程（`shared` + `composeApp` + `kotlin-tour`）。

**怎么用**：本文件每次加载；细节在 `references/`；命令在 `scripts/`。

## 什么时候不要用

- **Java 为主的传统安卓工程**：本包是纯 Kotlin + Compose，传统 View / XML 体系的判据不适用。
- **iOS / 鸿蒙交付**：KMP 共享层能在 PC 上跑单测，但不代出其它端产物。
- **完全没有设备**：设备门禁 `scripts/gates/device.mjs` 需要真机或模拟器；无设备时只能跑到 jvmTest 与编译。
- **只做单端且不打算复用逻辑**：KMP 的模块划分是额外成本（Compose 与 Gradle 部分仍然适用）。

## 三条铁律

1. **逻辑进 `commonMain`，平台差异留在装配层**：能写成纯函数的一律进共享层；只有真需要平台 API 的才用 `expect/actual` 或接口注入。
2. **共享层必须能在 PC 上测**：`./gradlew :shared:jvmTest` 一条命令跑完，不开模拟器、不用 Robolectric。
   但它只证明**逻辑可测**，**不等于可移植**——JVM target 有 `java.*`，`import java.time.*` 一样编得过、
   测试一样绿。可移植性由 `check_all` 前置的 **commonMain 平台 API 扫描**保证（非 JVM target 的编译是更强的证据，本包未接）。
3. **判据外置**：不接受"我看着对"；每条结论落到 tsc 等价的命令（`jvmTest` / `compileDebugKotlin` / 设备断言）。

## 分册索引

| 分册 | 何时读 | 一句话 |
|------|--------|--------|
| `references/workflow.md` | 每个任务开头 | 7 步流水线 + 已有工程抽共享层的顺序 |
| `references/versions.md` | 动版本/升级/报错 | 钉版表、怎么查 Maven 元数据、升级三步 |
| `references/kmp-structure.md` | 刚生成完/加 target | 模块职责、sourceSet 布局、expect-actual vs 接口注入 |
| `references/compose-ui.md` | 写界面 | token → Compose 映射、insets、语义、状态提升 |
| `references/android-packaging.md` | 出包/装不上 | compileSdk、签名、R8、ABI、release |
| `references/testing-gates.md` | 收尾/加测试 | jvmTest 分层、跨实现对账、设备断言 |
| `references/pitfalls.md` | 出 bug | 9 个实测坑 |

## 钉版基线（2026-11 实测可用）

| 项 | 版本 | 说明 |
|---|---|---|
| Kotlin | **2.1.20** | 与 Compose 编译器插件同版本（K2 起编译器随 Kotlin 发布） |
| AGP | **8.9.3** | 官方支持到 **API 35**（compileSdk 36 需要 AGP 8.10+）；需要 Gradle ≥ 8.11 |
| Gradle | **8.14.3** | 由 wrapper 自动下载；**wrapper jar 随技能包自带** |
| Compose BOM | **2025.06.00** | runtime/ui/foundation/material3 统一由 BOM 管版本 |
| activity-compose | 1.10.1 | `setContent` 入口 |
| JDK | 17 | AGP 8.9 基线 |
| compileSdk / targetSdk | 35 | AGP 8.9 上限是 API 35。**要上 Google Play 就得先升 AGP**：Play 自 2026-08-31 起要求新应用与更新 targetSdk ≥ 36 —— 只改数字会在配置阶段被 AGP 拦下 |
| minSdk | 24 | 降它要检查依赖 |
| kotlinx-datetime | 0.6.2 | `LocalDate + DatePeriod` 自带日历语义 |
| kotlinx-serialization-json | 1.8.1 | 与 Kotlin 2.1 配套 |
| kotlinx-coroutines | 1.10.1 | 含 `-android` 变体 |

## 版本敏感清单（照抄会出事）

| 写法 | 事实 |
|---|---|
| `gradle-wrapper.jar` 只写 properties 不落 jar | 换台机器 `./gradlew` 直接 `Could not find or load main class` ⇒ 本技能把 jar 一起带（并有 base64 兜底） |
| `kotlin("android")` 与 `kotlin("multiplatform")` 在同一个模块 | 必须分开：`shared` 用 multiplatform，`composeApp` 用 android |
| Compose 编译器插件版本与 Kotlin 不一致 | K2 之后必须同版本（`org.jetbrains.kotlin.plugin.compose` = Kotlin 版本） |
| `statusBarsPadding()` 直接写 | 没 `WindowCompat.setDecorFitsSystemWindows(window, false)` 时它永远返回 0（insets 被系统吃掉） |
| `decorationBox` 里的占位符 | **不进无障碍树**，读屏用户完全不知道输入框能输什么 ⇒ 必须补 `contentDescription` |
| `Modifier.shadow()` 当 elevation | 只画阴影不参与层级；要真实层级用 `Surface(elevation=…)` |
| `combinedClickable` | 仍是 `@ExperimentalFoundationApi`，要 `@OptIn` |
| release 不配签名 | `assembleRelease` 产出 unsigned APK，`adb install` 报 `INSTALL_PARSE_FAILED_NO_CERTIFICATES` |
| 用 `java.time` 写 `commonMain` | JVM 有、Native/JS 没有 ⇒ 用 `kotlinx-datetime` |

## 硬规则 12 条

| # | 规则 |
|---|------|
| 1 | 颜色/间距/字号禁止字面量，一律来自生成的 `Tokens.kt` |
| 2 | `commonMain` 禁 `android.*` / `java.*` 导入（`commonTest` 会暴露） |
| 3 | 逻辑要么纯函数（`object Domain`），要么通过接口注入平台能力 |
| 4 | `suspend` 只在边界用；领域层保持同步纯函数便于测试 |
| 5 | 落盘走 `Dispatchers.IO`，失败写进 state 显示（不静默吞） |
| 6 | 列表用 `LazyColumn` + 稳定 `key` |
| 7 | 日期用 `kotlinx-datetime`，存 `YYYY-MM-DD` 字符串 |
| 8 | ID 用 `String` 或 `value class`，禁 `Int` 硬转 |
| 9 | 所有可见文本都要能被无障碍树读到（语义缺失视为 bug） |
| 10 | 每个 `expect` 都必须有全部 target 的 `actual`（缺一个编译期就红——这是优点） |
| 11 | release 必须配签名，且 demo 证书要在 README 里写明"仅供本地安装" |
| 12 | 禁止为过门禁改门禁；豁免登记理由与到期条件 |

## 七步流水线（细节见 `references/workflow.md`）

| 步 | 动作 | 判据 |
|----|------|------|
| S1 | `doctor.mjs` 体检 | FAIL=0 |
| S2 | `scaffold.mjs` 生成 | 三个模块 + wrapper 就位 |
| S3 | 领域写进 `commonMain` | `:shared:jvmTest` 能跑 |
| S4 | token 生成 | `tokens.mjs --check` 一致 |
| S5 | Compose 壳接上 | `:composeApp:compileDebugKotlin` 通过 |
| S6 | 设备自证 | 窗口聚焦 + 文案断言 + 截图 |
| S7 | 出包 | `assembleRelease` 有签名，能装 |

## 门禁顺序（不能倒）

```
token 对账 → :shared:jvmTest → :composeApp:compileDebugKotlin → 设备断言
```

## 可执行工具

| 命令 | 作用 | 判据 |
|------|------|------|
| `node scripts/doctor.mjs [--strict]` | 体检（JDK/SDK/adb/wrapper/网络） | FAIL=0 |
| `node scripts/scaffold.mjs --dir ../app --name X --pkg com.x.y [--build]` | 生成 KMP 工程 | 出包成功 |
| `node scripts/tokens.mjs --project ../app [--check]` | token → `Tokens.kt` | 无漂移 |
| `node scripts/gates/check_all.mjs --project ../app [--device …]` | 四层门禁 | 全 PASS。**设备层未加 `--device` 时不计入层数**，汇总写"N/N 层"并注明未启用；缺 `design/tokens.json` 直接 FAIL（不再"跳过即通过"） |
| `node verify.mjs` | 技能包自检 | 无问题 |

## 诚实边界

- **wrapper 自带**：不装 Gradle 也能构建；但**首次构建要联网**下载 Gradle 发行版与依赖。
- **iOS target 能写不能编**：Windows/Linux 上没有 Kotlin/Native 的 iOS 工具链，别承诺产物。
- **签名不代劳**：scaffold 只生成 demo 证书，正式发布你要自己的 keystore。
- **模板是基线**：生成的 HabitLab 是已验证示例，业务替换点是 `shared/src/commonMain` 与 `composeApp/src/main`。

## 安装

```bash
cp -r kotlin-kmp-android <你的工程>/.agents/skills/kotlin-kmp-android
```

技能没出现先跑 `node verify.mjs`。

## 与其他技能的关系

- 不确定该用哪个包：先走 `arch-router`，跨栈任务按它给的顺序加载，**不要并行读两本**。
- 从零生成骨架并跑到第一道门禁：`arch-scaffold`。
- 评审现有工程：`arch-review`——它把本包的分册并行分给子代理，比顺序读便宜。
