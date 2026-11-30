# 演进记录

## 1.0 — 2026-11-21

初版。规则来自一次真实落地：纯 Kotlin 2.1.20 + Compose + KMP（Android 14 模拟器，Windows 宿主），与同一款应用的 RN 实现做逐值对照。

### 为什么技能包里要带 `gradle-wrapper.jar`
第一次移植到另一台机器时，只带了 `gradle-wrapper.properties`，`./gradlew` 直接报 `Could not find or load main class org.gradle.wrapper.GradleWrapperMain`。这个错误看起来像"Gradle 没装"，实际是 jar 缺失。**wrapper 的 jar 与 properties 是一对**，所以本包把 jar 一起带，并额外放一份 base64 兜底（文本通道传输会丢二进制）。

### 为什么存储用接口注入而不是 `expect class`
`expect class HabitStore(context: Context)` 会把 Android 的 `Context` 概念拖进 `commonMain`，JVM target 只能伪造一个假 Context。改成 `interface KeyValueStore` + 构造注入后，`HabitRepository` 完全平台无关，`jvmTest` 直接用临时目录验证持久化往返——**不开模拟器就把持久化测了**。

### 为什么保留 `expect/actual` 的演示
`expect fun platformName()` 这类轻能力用 expect/actual 是最省事的：少一个 target 的实现就编译期报错。技能里同时演示两种手法，是为了让人学会判断"什么时候用哪个"，而不是背一个答案。

### 为什么门禁第一层是 token 对账而不是编译
编译慢（几十秒到几分钟），token 对账是毫秒级且能抓到"手改了生成物"这种最常见、最不容易被 review 发现的漂移。**便宜又高频的判据应该先跑**。

### 为什么把 Compose 语义问题写成一等公民
实测：`decorationBox` 里的占位符**完全不进无障碍树**，用 `uiautomator` 做断言时会直接缺一条。这不是"测试脚本的问题"，是**产品缺陷**（读屏用户不知道输入框能输什么）。所以规则写成"先修代码补语义，再让断言同时认 text 与 content-desc"，并把顺序当硬约束。

### 为什么 release 签名放进脚手架
`assembleRelease` 默认不签名，产物装不上，而错误信息（`INSTALL_PARSE_FAILED_NO_CERTIFICATES`）对新手完全不知所云。脚手架用 keytool 现场生成 demo 证书，把"能装"变成默认结果；同时在文档里明确"demo 证书不能上架"。

### 为什么钉住 Kotlin 与 Compose 插件同版本
K2 之后 Compose 编译器随 Kotlin 发布，版本错配的报错信息非常不直观（说你用了 `@Composable` 但插件没启用之类）。钉死并写进检查清单，比事后排错便宜。
