# 安卓打包卷：签名、R8、ABI、release

## 一、三个"名字"别搞混

| 名字 | 在哪定义 | 作用 | 常见错 |
|---|---|---|---|
| `namespace` | 模块 `build.gradle.kts` | 源码包名、`R` 类包名 | 与源码目录不一致 → 找不到 `R` |
| `applicationId` | `composeApp` 的 `defaultConfig` | **安装包名**（`adb` 里用的） | 与 `namespace` 不同时 `am start` 必须写全类名 |
| 源码 package | `.kt` 文件首行 | 编译单元归属 | 目录与 package 不一致能被编过，但会误导人 |

`am start` 的正确写法是 **`<applicationId>/<完全限定类名>`**：

```bash
adb shell am start -n com.example.myapp.compose/com.example.myapp.app.MainActivity
```

写错就是 `Error type 3: Activity class {...} does not exist`——不是没装，是名字不对。

## 二、签名

debug 包用系统 debug keystore，能装；**release 默认不签名**，`adb install` 会报 `INSTALL_PARSE_FAILED_NO_CERTIFICATES`。

最少配法（demo）：

```kotlin
android {
    signingConfigs {
        create("demo") {
            storeFile = file("../keystore/demo.jks")
            storePassword = "…"
            keyAlias = "…"
            keyPassword = "…"
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("demo")
        }
    }
}
```

正式项目：口令放 `~/.gradle/gradle.properties` 或环境变量，**不要提交进仓库**。

生成：

```bash
keytool -genkeypair -v -keystore demo.jks -alias habitlab \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass habitlab -keypass habitlab -dname "CN=Demo, C=CN"
```

## 三、R8 / minify

| 场景 | 建议 |
|---|---|
| 内部分发 / 演示 | `isMinifyEnabled = false`（少一类崩溃源） |
| 上架 | 开 R8 + 保留规则；**必须**在真机跑一遍全流程 |
| 开了 R8 后崩溃但 debug 正常 | 99% 是反射/序列化被裁剪：给 `@Serializable` 类加 keep 规则 |

开 R8 的判据：`release` 包在真机上把每个页面都点一遍，且 `logcat` 无 `ClassNotFoundException`。

## 四、ABI

Compose 应用通常没有自写 native 代码，但依赖里可能带 `.so`（如 `androidx.graphics.path`）。默认打包会把所有 ABI 都带进来：

```bash
unzip -l composeApp-release.apk | grep 'lib/'
```

要减小体积可按 ABI 拆分：

```kotlin
android {
    splits { abi { isEnable = true; reset(); include("arm64-v8a", "x86_64"); isUniversalApk = false } }
}
```

判据：真机装 `arm64-v8a` 那个、模拟器装 `x86_64` 那个，都能启动。

## 五、release 出包后的三条验证

```bash
# 1) 有签名
"$ANDROID_HOME/build-tools/<ver>/apksigner" verify --print-certs app-release.apk

# 2) 能装能起
adb install -r app-release.apk
adb shell am start -n <applicationId>/<全限定类名>

# 3) 数据真落盘（杀进程再进）
adb shell am force-stop <applicationId>
adb shell am start -n <applicationId>/<全限定类名>
# 之前的打卡/新增还在 = 持久化真的工作
```

第 3 条最容易被跳过，也最容易翻车：SharedPreferences 用 `commit()` 还是 `apply()`、写在哪把 key、序列化版本号对不对，只有"杀进程再进"才能验出来。

## 六、版本号

```kotlin
defaultConfig {
    versionCode = 1        // 整数，每次上架 +1，不能回退
    versionName = "1.0"    // 展示用
}
```

`versionCode` 回退会导致无法覆盖安装（只能先卸载，用户数据全丢）。

## 七、常见安装/运行错误对照

| 报错 | 原因 |
|---|---|
| `INSTALL_PARSE_FAILED_NO_CERTIFICATES` | release 没签名 |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | 设备上已装的是另一张证书签的（先 uninstall） |
| `INSTALL_FAILED_NO_MATCHING_ABIS` | 只打了与设备不符的 ABI |
| `Error type 3: Activity class does not exist` | `am start` 的类名不是完全限定名 |
| 装上但闪退、logcat 有 `ClassNotFoundException` | 开了 R8 缺 keep 规则 |
| 装上白屏（Compose） | `setContent` 没被调用 / 主题把窗口背景设成同色 |
