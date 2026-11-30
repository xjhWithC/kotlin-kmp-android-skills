# kotlin-kmp-android（技能包 v1.0）

把 **纯 Kotlin / Jetpack Compose / Kotlin Multiplatform** 安卓应用从空目录做到"能装、能测、逻辑可复用"，并把经验变成可复跑的命令。

- **自包含**：钉版、坑、模板（含 `gradle-wrapper.jar`）、脚本都在目录里。
- **可执行**：`doctor` 体检、`scaffold` 生成、`tokens` 生成、`gates` 门禁、`verify` 自检；只用 Node 标准库。
- **不需要预装 Gradle**：wrapper 连 jar 一起带（还有 base64 兜底）。
- **可移植**：不写死盘符/用户名/SDK 路径。

## 30 秒上手

```bash
node scripts/doctor.mjs                                  # FAIL=0 再往下
node scripts/scaffold.mjs --dir ../my-app --name MyApp --pkg com.example.myapp
cd ../my-app
./gradlew :shared:jvmTest                                # 不开模拟器验共享层
./gradlew :composeApp:assembleDebug                      # 出包
node ../kotlin-kmp-android/scripts/gates/check_all.mjs --project .
```

生成的是**已验证可跑的基线**：三个模块（`shared` / `composeApp` / `kotlin-tour`）+ 单屏习惯打卡示例 + 共享层单测 + token 生成。
业务替换点：`shared/src/commonMain/`（规则）与 `composeApp/src/main/kotlin/`（界面）。

## 三个模块

| 模块 | 是什么 | 判据 |
|---|---|---|
| `shared` | KMP 共享层：`commonMain` 纯逻辑、`androidMain`/`jvmMain` 平台实现 | `:shared:jvmTest` 全绿 |
| `composeApp` | Android 壳：Activity + Compose UI + 装配 | `:composeApp:compileDebugKotlin` 通过 |
| `kotlin-tour` | 纯 JVM 语法演示（14 节，每节带断言） | `:kotlin-tour:run` 退出码 0 |

## 目录

| 文件 | 作用 |
|---|---|
| `SKILL.md` | 总纲：铁律、钉版、版本敏感清单、硬规则 12 条、流水线、门禁 |
| `references/workflow.md` | 7 步流水线 + 已有工程抽共享层的顺序 |
| `references/versions.md` | 钉版表 + Maven 元数据查法 + 升级三步 |
| `references/kmp-structure.md` | 模块切法、sourceSet、expect-actual vs 接口注入、何时不该用 KMP |
| `references/compose-ui.md` | token → Compose、insets 两件事、无障碍语义、状态提升 |
| `references/android-packaging.md` | 三种"包名"、签名、R8、ABI、release 三验 |
| `references/testing-gates.md` | 四层门禁、jvmTest、跨端对账、阳性对照 |
| `references/pitfalls.md` | 9 个实测坑 |
| `CHECKLIST.md` / `CONDENSED.md` / `PROMPT.md` / `RUNBOOK.md` | 清单 / 速查 / 指令卡 / 动作顺序 |
| `scripts/doctor.mjs` | 体检（JDK/SDK/adb/wrapper/网络） |
| `scripts/scaffold.mjs` | 一键生成（改包名含目录、生成签名、可选构建） |
| `scripts/tokens.mjs` | token → `Tokens.kt`，`--check` 防漂移 |
| `scripts/gates/check_all.mjs` | token → jvmTest → 壳编译 →（可选）设备 |
| `scripts/gates/device.mjs` | 设备自证 |
| `scripts/lib/env.mjs` | 环境探测（无硬编码路径） |
| `templates/` | 完整工程模板（含 wrapper jar 与设计 token 真源） |
| `verify.mjs` | 技能包自检 |

## 安装成技能

```bash
cp -r kotlin-kmp-android <你的工程>/.agents/skills/kotlin-kmp-android
```

技能没出现先跑 `node verify.mjs`（多数是 frontmatter 解析失败）。

## 能做什么 / 不能做什么

**能**：生成可编译可跑的 KMP 工程、PC 上测共享层、生成 token 产物、出带签名的 release 包、设备断言。

**不能**：编 iOS 产物（Windows/Linux 无工具链）、代你上架、离线首次构建。

优先级：**用户指令 > 工程既有规范 > 本技能 > 通用教程**。
