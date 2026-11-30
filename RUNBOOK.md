# RUNBOOK：真要把工程跑起来

## 0. 体检

```bash
node scripts/doctor.mjs
```

| 结果 | 动作 |
|---|---|
| FAIL=0 | 进 §2 |
| FAIL JDK | 装 JDK 17，设 `JAVA_HOME` |
| FAIL platforms/build-tools | `sdkmanager "platforms;android-35" "build-tools;35.0.0"` |
| FAIL 网络 | 配代理；Gradle 不走系统代理，必要时在 `gradle.properties` 写 `systemProp.https.proxyHost/Port` |
| WARN 无设备 | 仍可出包与跑单测；要设备自证再启模拟器 |

## 1. 装环境（只装缺的）

```bash
sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
# 模拟器（可选）
sdkmanager "system-images;android-34;default;x86_64" "emulator"
avdmanager create avd -n dev34 -k "system-images;android-34;default;x86_64" -d pixel_5
```

**不需要装 Gradle**：wrapper 随工程自带（含 jar）。

## 2. 生成

```bash
node scripts/scaffold.mjs --dir ../my-app --name MyApp --pkg com.example.myapp
```

| 失败点 | 处置 |
|---|---|
| 包名校验失败 | 反向域名、全小写、至少两段 |
| keytool 失败 | 降级为无签名；debug 构建不受影响，release 需自己配 |
| token 生成失败 | 修 `design/tokens.json`（`--check` 会指出差异位置） |
| `--build` 超时 | 首次要下 Gradle 发行版（约 130MB）+ 依赖；重试或先手动 `./gradlew --version` 预热 |

## 3. 先验共享层（最快的信号）

```bash
cd ../my-app
./gradlew :shared:jvmTest
```

这一步不通，后面的都别做。典型原因：`commonMain` 漏了平台 API。

## 4. 再编壳

```bash
./gradlew :composeApp:assembleDebug
adb install -r composeApp/build/outputs/apk/debug/composeApp-debug.apk
adb shell am start -n com.example.myapp.compose/com.example.myapp.app.MainActivity
```

组件名不确定时先查：

```bash
adb shell cmd package resolve-activity --brief com.example.myapp.compose
```

## 5. 设备自证

```bash
node scripts/gates/device.mjs \
  --pkg com.example.myapp.compose \
  --component com.example.myapp.compose/com.example.myapp.app.MainActivity \
  --expect "今日完成|最佳连续" --shot ./shots/home.png
```

## 6. 出 release

```bash
./gradlew :composeApp:assembleRelease
"$ANDROID_HOME/build-tools/<ver>/apksigner" verify --print-certs composeApp/build/outputs/apk/release/composeApp-release.apk
adb install -r composeApp/build/outputs/apk/release/composeApp-release.apk
```

判据三条：有 Signer #1、能装能起、force-stop 后数据还在。

## 7. 失败处置

| 现象 | 先看哪里 |
|---|---|
| 配置阶段就失败 | 根 `build.gradle.kts` 的插件版本、`settings.gradle.kts` 的仓库 |
| `Could not resolve` | 网络/镜像；`--info` 看具体 URL |
| 编译错误 | 第一条 error（Kotlin 后续错误经常是级联的） |
| 运行时崩溃 | `adb logcat -s AndroidRuntime:E` |
| 装上白屏 | 主题背景色、`setContent` 是否被调用 |

## 8. 做不到的事

| 目标 | 原因 | 替代 |
|---|---|---|
| 编 iOS | 需要 macOS + Kotlin/Native iOS 工具链 | 在 Mac 上另跑 |
| 上架 | 需要正式签名与商店账号 | 自备 keystore |
| 离线首次构建 | 要下 wrapper 与依赖 | 预热缓存后可 `--offline` |
