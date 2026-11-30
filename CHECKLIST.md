> **本文件是勾选视图。** 判据的定义以 `SKILL.md` 的硬规则表与 `references/` 为准；
> 两者不一致时以 `SKILL.md` 为准并回来修正本文件，不要为了过勾选而改判据。

# 检查清单（每个任务复制一份，父级等子级）

## A. 环境

- [ ] `node scripts/doctor.mjs` → FAIL=0
- [ ] JDK 17，`JAVA_HOME` 有效
- [ ] `ANDROID_HOME` 有 platforms≥35 / build-tools / platform-tools
- [ ] 有真机或 AVD（否则只能出包不能验）
- [ ] 网络可达 Google Maven / Maven Central / Gradle 发行版

## B. 生成

- [ ] `scaffold.mjs` 跑完，三个模块都在（`shared` / `composeApp` / `kotlin-tour`）
- [ ] `gradle/wrapper/gradle-wrapper.jar` 存在（不是只有 properties）
- [ ] 源码在 `composeApp/src/main/kotlin/<pkg 各段>/`（目录与包名一致）
- [ ] `keystore/*.jks` 存在（或明确知道 release 无签名）
- [ ] `design/tokens.json` 是唯一颜色来源

## C. 共享层

- [ ] `commonMain` 无平台专属 import —— 已由 `check_all` 的**前置步**固化（不用手工 grep，红了看输出里的 文件:行）
- [ ] 每个 `expect` 都有全部 target 的 `actual`
- [ ] 存储是接口注入（不是把 `Context` 传进 `commonMain`）
- [ ] `Domain` 是纯函数、无 IO、无全局可变状态
- [ ] 序列化用 `@SerialName` 固定 wire 格式

## D. 门禁

- [ ] `tokens.mjs --check` 无漂移
- [ ] `:shared:jvmTest` 全绿，含跨月/跨年/闰年/空集合/"昨天有今天没有"
- [ ] `:composeApp:compileDebugKotlin` 通过
- [ ] 设备断言 0 缺项 + 截图落盘
- [ ] 阳性对照做过：删一条规则 → jvmTest 红；改一个色值 → token 红；删语义 → 设备断言红

## E. 交付

- [ ] release 有 `Signer #1`（`apksigner verify`）
- [ ] `adb install -r` 成功
- [ ] 冷启动（force-stop 再进）数据还在
- [ ] README 写明：签名类型、ABI 范围、`am start` 用的完整组件名
- [ ] 如果开了 R8：真机全流程点一遍

## F. 收尾

- [ ] 没有为过门禁改门禁（改过则登记理由与到期条件）
- [ ] 新增可见文案已进设备断言
- [ ] `kotlin-tour` 能跑（团队内训/回归用）
