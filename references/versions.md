# 版本：钉死什么、怎么查、怎么升

## 一、钉版表

| 项 | 值 | 谁决定 | 能不能改 |
|---|---|---|---|
| Kotlin | `2.1.20` | 根 `build.gradle.kts` | 能，但 Compose 插件必须同版本 |
| Compose 编译器插件 | `2.1.20` | 同上 | **必须等于 Kotlin 版本** |
| AGP | `8.9.3` | 同上 | 能升，需 Gradle 与 compileSdk 匹配；**8.9 上限 API 35** |
| Gradle | `8.14.3` | wrapper properties | ≥8.11（AGP 8.9 要求） |
| Compose BOM | `2025.06.00` | composeApp | 升 BOM 会同时升 material3/ui |
| JDK | 17 | AGP | 18–21 可用，非基线 |
| compileSdk | 35 | composeApp / shared | 36 需 AGP 8.10+；Play 自 2026-08-31 起要求 ≥36，上架前先把 AGP 一起升 |
| minSdk | 24 | 同上 | 降它要查依赖 |
| kotlinx-datetime | `0.6.2` | shared | 0.7+ 有 API 变动（`Clock` 迁移） |
| kotlinx-serialization-json | `1.8.1` | shared | 与 Kotlin 主版本配套 |
| coroutines | `1.10.1` | shared / composeApp | — |

## 二、怎么查"版本存不存在"（别凭记忆）

```bash
# 元数据列表
curl -s https://repo1.maven.org/maven2/org/jetbrains/kotlin/kotlin-gradle-plugin/maven-metadata.xml | grep -o '<version>[^<]*' | tail
curl -s https://dl.google.com/dl/android/maven2/com/android/tools/build/gradle/maven-metadata.xml | grep -o '<version>[^<]*' | tail

# 单个版本是否存在（200 = 存在）
curl -I https://dl.google.com/dl/android/maven2/androidx/compose/compose-bom/2025.06.00/compose-bom-2025.06.00.pom
curl -I https://repo1.maven.org/maven2/org/jetbrains/kotlinx/kotlinx-datetime/0.6.2/kotlinx-datetime-0.6.2.pom
```

PowerShell 等价写法（不用 curl）：

```powershell
try { (Invoke-WebRequest -Method Head -Uri '<上述 URL>' -UseBasicParsing -TimeoutSec 15).StatusCode } catch { 'missing' }
```

**判据：HTTP 200。** 元数据里能查到不代表一定能解析（有些是 BOM-only 或 platform 包），最终仍以一次成功构建为准。

## 三、升级 Kotlin 的三步

1. 改根 `build.gradle.kts` 的 Kotlin 与 `org.jetbrains.kotlin.plugin.compose` 到**同一**版本
2. `./gradlew :shared:jvmTest` —— 先验证纯逻辑，编译错误在这里最容易定位
3. `./gradlew :composeApp:assembleDebug` —— 再验证 Compose 编译器与 BOM 兼容

判据：两步都绿 + 设备能装能跑。**不要**先动 Compose BOM：BOM 动的是运行时库，Kotlin 动的是编译器，先动编译器更好回退。

## 四、升级 Gradle

改 `gradle/wrapper/gradle-wrapper.properties` 的 `distributionUrl` 即可，wrapper jar 不用换（同一个 jar 支持多版本）。

判据：改完 `./gradlew --version` 输出新版本，且 `./gradlew :composeApp:assembleDebug` 通过。

## 五、症状对照

| 症状 | 原因 |
|---|---|
| `Could not find or load main class org.gradle.wrapper.GradleWrapperMain` | 只有 properties 没有 `gradle-wrapper.jar` |
| `Unsupported class file major version` | JDK 太新/太旧 |
| `Compose Compiler ... incompatible with Kotlin` | 插件版本≠Kotlin 版本 |
| `Cannot access 'java.time.LocalDate'`（在 commonMain） | 用了 JVM-only API |
| `Expect declaration ... has no actual` | 某 target 缺 `actual` |
| `Duplicate class kotlin.collections...` | 依赖里混了两个 kotlin-stdlib 版本（常见于 template 冲突） |
| `INSTALL_PARSE_FAILED_NO_CERTIFICATES` | release 没配签名 |

## 六、为什么全部钉死而不写 `latest.release`

Gradle 的 `latest.release` 会让同一份代码在不同时间构建出不同产物；而 KMP 里 Kotlin 编译器、Compose 插件、BOM 三者有强耦合。钉死 + wrapper 自带 = **同一份技能包在任何机器上产出同样的依赖图**，这是"一键生成"可复现的前提。
