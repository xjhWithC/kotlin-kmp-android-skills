# 一页速查（Kotlin / Compose / KMP）

## 三条铁律
1. 逻辑进 `commonMain`，平台差异留在装配层（接口注入优先于 expect/actual）
2. 共享层必须能在 PC 上测：`./gradlew :shared:jvmTest` 一条命令
3. 判据外置，不接受"我看着对"

## 四条命令 0→1
```bash
node scripts/doctor.mjs                                   # FAIL=0
node scripts/scaffold.mjs --dir ../app --name X --pkg com.x.y
node scripts/gates/check_all.mjs --project ../app
./gradlew :composeApp:assembleRelease                     # 有签名才装得上
```

## 钉版
Kotlin 2.1.20 · Compose 插件 2.1.20（**必须同版本**）· AGP 8.9.3 · Gradle 8.14.3 · BOM 2025.06.00 · JDK 17 · compileSdk 35

## 门禁顺序（不能倒）
token 对账 → `:shared:jvmTest` → `:composeApp:compileDebugKotlin` → 设备断言

## 六条最容易犯
| 错 | 对 |
|---|---|
| 只有 wrapper properties | 必须带 `gradle-wrapper.jar` |
| `commonMain` 用 `java.time` | 用 `kotlinx-datetime` |
| Compose 插件版本≠Kotlin | 两处同版本 |
| `decorationBox` 占位符当已暴露 | 补 `contentDescription` |
| `statusBarsPadding()` 直接写 | 先 `setDecorFitsSystemWindows(false)` |
| release 不配签名 | `signingConfigs` + `apksigner verify` |

## 排错顺序
`* What went wrong` 第一条 → `:shared:compileKotlinJvm` → `:composeApp:compileDebugKotlin` → `dependencies` 看冲突 → 设备

## 出包后必验三条
1. `apksigner verify --print-certs` 有 Signer #1
2. `adb install -r` + `am start` 用**完全限定组件名**
3. `force-stop` 再进，数据还在

## 诚实边界
- iOS target 能写不能编（Windows/Linux 无 Kotlin/Native iOS 工具链）
- 不代你申请签名/上架
- 首次构建要联网（wrapper 与依赖）
- 模板是基线，业务换 `shared/commonMain` + `composeApp/src/main`
