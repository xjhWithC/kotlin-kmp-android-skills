# 纯 Kotlin · Compose · KMP 安卓 · kotlin-kmp-android

> 把 **纯 Kotlin / Jetpack Compose / Kotlin Multiplatform** 安卓应用从空目录做到「能装、能测、逻辑可复用」，并把这些经验变成可复跑的命令。

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="Skill" src="https://img.shields.io/badge/format-AI%20Skill-6f42c1">
  <img alt="Version" src="https://img.shields.io/badge/version-1.0-informational">
  <img alt="Kotlin" src="https://img.shields.io/badge/Kotlin-2.1.20-7F52FF">
  <img alt="Compose" src="https://img.shields.io/badge/Compose%20BOM-2025.06-4285F4">
</p>

## 这是什么

一个可直接被 AI 编程助手加载的 **Skill**：与业务无关的规则集 + 可执行工具链。

给一个包名，生成一个**能编译、能跑共享层单测、能装**的 KMP 工程（`shared` + `composeApp` + `kotlin-tour`）；
给一个 Compose / Gradle / 签名报错，按分册定位。

三个模块的分工是这套规则的核心：**逻辑进 `commonMain`，平台差异留在装配层，共享层必须能在 PC 上测。**

## 技术栈（钉版基线）

| 项 | 版本 | 说明 |
|---|---|---|
| Kotlin | **2.1.20** | KMP 与 Compose 编译器插件同版本 |
| AGP | **8.9.3** | 与 Gradle / JDK 的兼容区间见 `references/versions.md` |
| Gradle | **8.14.3** | wrapper 连 `gradle-wrapper.jar` 一起带，另有 base64 兜底 |
| Compose BOM | **2025.06** | 所有 Compose 依赖由 BOM 统一 |
| JDK | **17** | AGP 8.x 基线 |
| 共享层 | **Kotlin Multiplatform** | `commonMain` / `androidMain` / `jvmMain` |
| 测试 | **kotlin.test + JUnit** | `:shared:jvmTest` 在 PC 上跑，不开模拟器 |
| 构建脚本 | **Kotlin DSL**（`.gradle.kts`） | 不用 Groovy DSL |
| 工具脚本 | **Node 标准库** | 技能包自身零依赖，不需要 `npm install` |

## 架构

### 模块

```
shared/          KMP 共享层
├─ commonMain     纯 Kotlin 逻辑（领域规则、仓储接口、纯函数）
├─ commonTest     共享层单测（可在 jvm 上跑）
├─ androidMain    平台实现（Context / 平台 API）
└─ jvmMain        平台实现（桌面 / CI 用）

composeApp/      Android 壳：MainActivity + Compose UI + 依赖装配
kotlin-tour/     纯 JVM 语法演示（14 节，每节带断言，可 `:kotlin-tour:run`）
```

### 依赖方向

```
composeApp ──▶ shared ◀── kotlin-tour
                  │
        commonMain（纯逻辑，零 Android 依赖）
                  ▲
        androidMain / jvmMain（平台实现，被 commonMain 的 expect 或接口注入）
```

`commonMain` **不得 import `java.*` / `android.*`**：这条既靠人守，也靠 `check_all` 的前置扫描机器判。

### 三条铁律

1. **逻辑进 `commonMain`，平台差异留在装配层**：能写成纯函数的一律进共享层；只有真需要平台 API 的才用 `expect/actual` 或接口注入。
2. **共享层必须能在 PC 上测**：`./gradlew :shared:jvmTest` 一条命令跑完，不开模拟器、不用 Robolectric。但它只证明**逻辑可测**，不等于**可移植**——可移植性由 `commonMain` 平台 API 扫描保证。
3. **判据外置**：不接受"我看着对"；每条结论落到一条可复跑命令（`jvmTest` / `compileDebugKotlin` / 设备断言）。

## 特点

- **自包含**：钉版、坑、模板、`gradle-wrapper.jar` 全在目录里，换台电脑不用先装 Gradle。
- **一键脚手架**：`scaffold.mjs` 改包名（含目录层级）、生成签名、可选直接构建。
- **token 单一真源**：设计 token 只有 `templates/design/tokens.json` 一处，`tokens.mjs` 生成 `Tokens.kt`，`--check` 防漂移。
- **免模拟器验证**：`jvmTest` 跑共享层逻辑；设备门禁 `device.mjs` 只在有真机/模拟器时补最后一层。
- **12 条硬规则**：颜色/间距禁用字面量、insets 处理、无障碍语义、状态提升等，能机器判的都接进了 `check_all`。
- **9 个实测坑**：Compose 合并节点导致文案断言误判、`gradle-wrapper.jar` 缺失、包目录层级错乱、ABI/签名等。
- **可移植**：脚本不写死盘符 / 用户名 / SDK 路径，Windows / macOS / Linux 都能跑。
- **诚实边界**：不吹"能出 iOS 产物"——Windows/Linux 没有工具链，本包只保证安卓侧与共享层可测。

## 快速开始

需要 Node ≥ 18、JDK 17、Android SDK（要出包时）。

```bash
# 1. 体检（FAIL=0 再往下）
node scripts/doctor.mjs

# 2. 生成工程
node scripts/scaffold.mjs --dir ../my-app --name MyApp --pkg com.example.myapp
cd ../my-app

# 3. 不开模拟器验共享层
./gradlew :shared:jvmTest

# 4. 出 debug 包
./gradlew :composeApp:assembleDebug

# 5. 门禁：token → jvmTest → 壳编译 →（可选）设备
node ../kotlin-kmp-android/scripts/gates/check_all.mjs --project .
```

生成物是**已验证可跑的基线**：三个模块 + 单屏习惯打卡示例（打卡、连续天数、7 日格、本地持久化）+ 共享层单测 + token 生成。
业务替换点只有两处：`shared/src/commonMain/`（规则）与 `composeApp/src/main/kotlin/`（界面）。

## 仓库结构

| 路径 | 作用 |
|---|---|
| `SKILL.md` | 总纲：铁律、钉版、版本敏感清单、硬规则 12 条、流水线、门禁 |
| `references/` | 7 个分册：工作流 / 钉版 / KMP 结构 / Compose UI / 打包 / 测试门禁 / 踩坑 |
| `templates/` | 完整工程模板（含 wrapper jar、设计 token 真源、三模块示例） |
| `scripts/scaffold.mjs` | 一键生成（改包名含目录、生成签名、可选构建） |
| `scripts/tokens.mjs` | token → `Tokens.kt`，`--check` 防漂移 |
| `scripts/doctor.mjs` | 体检：JDK / SDK / adb / wrapper / 网络 |
| `scripts/gates/check_all.mjs` | 收尾门禁：token → jvmTest → 壳编译 →（可选）设备 |
| `scripts/lib/env.mjs` | 环境探测（无硬编码路径） |
| `verify.mjs` | 技能包自检 |
| `CHANGELOG.md` / `CHECKLIST.md` / `CONDENSED.md` / `PROMPT.md` / `RUNBOOK.md` | 演进记录 / 清单 / 速查 / 指令卡 / 动作顺序 |

## 作为 AI Skill 安装

```bash
git clone https://github.com/xjhWithC/kotlin-kmp-android-skills.git \
  ~/.agents/skills/kotlin-kmp-android

# 或放进具体工程：<项目>/.claude/skills/ 、<项目>/.agents/skills/
node ~/.agents/skills/kotlin-kmp-android/verify.mjs   # 装完先自检
```

技能没出现，先跑 `node verify.mjs`（多数是 frontmatter 解析失败）。没有技能机制时贴 `PROMPT.md` 或 `CONDENSED.md`。

## 适用与边界

**适用**：新建纯 Kotlin 安卓工程、把业务逻辑抽到 KMP 共享层、Compose 布局/语义/insets 排查、Gradle 版本与签名问题、想让安卓逻辑在 CI 上不开模拟器就能测。

**不适用**：以 Java 为主的传统安卓工程（判据按纯 Kotlin + Compose 写）；iOS / 鸿蒙交付（共享层能在 PC 跑单测，但不代出这些端产物）；完全没有设备又需要设备断言（只能跑到 jvmTest 与编译）；只做单端且不打算复用逻辑（KMP 的模块划分是额外成本，Compose 与 Gradle 部分仍然适用）。

## 相关技能（同系列）

| Skill | 技术栈 | 解决什么 |
|---|---|---|
| [java-backend-architecture-skills](https://github.com/xjhWithC/java-backend-architecture-skills) | Spring Boot 3 · MyBatis · MySQL · Redis | 服务端分层、事务边界、鉴权与多模块骨架 |
| [pc-react-architecture-skills](https://github.com/xjhWithC/pc-react-architecture-skills) | React 18 · TS · Vite · AntD 5 | PC 后台/门户的 React 架构与状态分工 |
| [pc-vue-architecture-skills](https://github.com/xjhWithC/pc-vue-architecture-skills) | Vue 3 · Pinia · Vite · Element Plus | PC 后台/门户的 Vue3 架构与门禁 |
| [rn-android-app-skills](https://github.com/xjhWithC/rn-android-app-skills) | React Native 0.81 | RN 安卓 0→1 与 release 交付 |
| [vue-flutter-translate-skills](https://github.com/xjhWithC/vue-flutter-translate-skills) | Vue3 → Flutter · 四端 | 逐页翻译成 Flutter（H5/Android/iOS/鸿蒙） |

## 许可证

[MIT](LICENSE) —— 可商用、可修改、可再分发，保留版权声明即可。
