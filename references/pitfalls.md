# 9 个实测坑（症状 → 根因 → 改法 → 判据）

## 1. `./gradlew` 报 `Could not find or load main class org.gradle.wrapper.GradleWrapperMain`

**症状**：换了台机器/从压缩包解出来，`./gradlew` 直接挂。
**根因**：只带了 `gradle/wrapper/gradle-wrapper.properties`，**没带 `gradle-wrapper.jar`**（或者解压时把它弄丢了）。
**改法**：把 jar 一起带上；本技能模板自带，且提供 `assets/gradle-wrapper.jar.b64` 兜底（scaffold 发现缺 jar 会自动还原）。
**判据**：`./gradlew --version` 能打印版本，而不是类加载错误。

## 2. `Expect declaration ... has no actual`

**症状**：加了新 target 后整包不编。
**根因**：`commonMain` 里的 `expect` 声明，新 target 没有对应 `actual`。
**改法**：补 `actual`；如果这能力不该被硬性要求，说明它应该改成**接口注入**而不是 `expect`。
**判据**：`./gradlew :shared:compileKotlinJvm :shared:compileDebugKotlinAndroid` 都过。

## 3. `commonMain` 里用了 `java.time` / `android.*`

**症状**：JVM target 编过，Android/其它 target 编不过；或 `jvmTest` 过了但 App 崩。
**根因**：平台 API 漏进共享层。
**改法**：日期用 `kotlinx-datetime`（`LocalDate`、`DatePeriod`、`Clock.System.todayIn`）；Android 能力通过接口注入。
**判据**：`grep -rn "^import java\.\|^import android\." shared/src/commonMain` 命中 0。

## 4. Compose 的占位符不进无障碍树

**症状**：设备断言里读不到"请输入…"，读屏用户也读不到。
**根因**：`decorationBox` 里的 `Text` 只是画出来的，不参与语义合并。
**改法**：给 `BasicTextField` 补语义：

```kotlin
Modifier.semantics { if (value.isEmpty()) contentDescription = "添加一个新习惯…" }
```
**判据**：`uiautomator dump` 里出现该 `content-desc`。
**注意顺序**：先修代码补语义，再让断言同时认 `text`/`content-desc`——不能先用放宽判据把红变绿。

## 5. `statusBarsPadding()` 不生效

**症状**：标题被状态栏压住，代码里明明加了 padding。
**根因**：没调 `WindowCompat.setDecorFitsSystemWindows(window, false)`，insets 已被系统消费，padding 返回 0。
**改法**：Activity `onCreate` 里先关掉 fitsSystemWindows，再在 Composable 里吃 insets。
**判据**：截图里标题顶边与状态栏底边有间距，且 `adb shell dumpsys window` 里状态栏区域与内容区不重叠。

## 6. `am start` 报 `Error type 3: Activity class does not exist`

**症状**：包明明装上了，启动报"类不存在"。
**根因**：`namespace`（源码包）≠ `applicationId`（安装包名）时，用了 `.MainActivity` 简写或拼错包。
**改法**：写全 `applicationId/完全限定类名`。查真实组件名：

```bash
adb shell cmd package resolve-activity --brief <applicationId>
```
**判据**：上面命令输出的组件名能被 `am start` 原样接受。

## 7. release 包装不上：`INSTALL_PARSE_FAILED_NO_CERTIFICATES`

**症状**：debug 能装，release 装不上。
**根因**：`assembleRelease` 默认不签名。
**改法**：配 `signingConfigs` 并在 `buildTypes.release` 里引用（demo 用 keytool 现场生成）。
**判据**：`apksigner verify --print-certs` 输出 `Signer #1`。

## 8. 换了签名装不上：`INSTALL_FAILED_UPDATE_INCOMPATIBLE`

**症状**：改了 keystore 后覆盖安装失败。
**根因**：设备上已装包是另一张证书签的。
**改法**：`adb uninstall <applicationId>` 再装（会清数据）。
**判据**：`adb install` 输出 Success。

## 9. AndroidX 依赖版本冲突 / `Duplicate class`

**症状**：`Duplicate class androidx.compose.runtime...` 或 `kotlin-stdlib` 版本冲突。
**根因**：手动给某个 Compose 库写了版本，与 BOM 冲突；或多模块各自引了不同版本的 kotlin-stdlib。
**改法**：Compose 全家只用 BOM（`platform("androidx.compose:compose-bom:…")`，依赖不写版本号）；Kotlin 相关统一由插件带。
**判据**：`./gradlew :composeApp:dependencies` 里同一 group 只有一个版本。

---

## 附：三个"不是坑但会被当成坑"

| 现象 | 真相 |
|---|---|
| `Could not resolve ...` 但浏览器能打开 | Gradle 不走系统代理，要在 `gradle.properties` 配 `systemProp.http(s).proxyHost/Port` |
| 首次构建特别慢（5-10 分钟） | 在下 Gradle 发行版 + 全部依赖；第二次起是秒级 |
| `warning: 'when' is exhaustive so 'else' is redundant` | Kotlin 2.x 对 `enum`/sealed 的更严格提示，删掉 `else` 即可 |
