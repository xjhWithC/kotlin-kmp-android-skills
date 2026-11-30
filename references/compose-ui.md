# Compose UI：token、insets、语义、状态

## 一、token → Compose 映射

| token | Compose 写法 | 备注 |
|---|---|---|
| 颜色 | `Tokens.Colors.accent`（`Color`） | 生成物里已是 `Color(0xFF...)` |
| 间距/圆角 | `Tokens.Spacing.lg`（`Dp`） | 直接用，不要 `.dp` 二次转换 |
| 字号 | `Tokens.Type.titleSize`（`Sp`） | 行高另给 `lineHeight` |
| 字重 | `FontWeight.SemiBold` | 由 `"600"` 映射，别在组件里再判断 |
| 阴影 | `Modifier.shadow(2.dp, shape)` | 只画阴影，不参与层级 |
| 真实层级 | `Surface(elevation = 2.dp)` | 会参与无障碍/裁剪语义 |

文本样式集中定义一次（本技能的 `HabitText`），组件只引用：

```kotlin
val title = TextStyle(
    fontSize = Tokens.Type.titleSize,
    lineHeight = Tokens.Type.titleLineHeight,
    fontWeight = FontWeight.SemiBold,
)
```

## 二、insets：两件必须同时做的事

```kotlin
// 1) 让内容画到系统栏下面
WindowCompat.setDecorFitsSystemWindows(window, false)
WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightStatusBars = true
```

```kotlin
// 2) 自己吃掉 insets
Column(Modifier.fillMaxSize().background(Tokens.Colors.bg).statusBarsPadding()) { … }
// 底部固定条：
Row(Modifier.navigationBarsPadding().imePadding()) { … }
```

**坑**：只做第 2 步不做第 1 步，`statusBarsPadding()` 永远返回 0（系统已经把 insets 消费掉了），现象是"标题被状态栏压住，但代码看起来明明写了 padding"。

## 三、无障碍语义：默认是不够的

| 元素 | 默认行为 | 需要做什么 |
|---|---|---|
| `Text` | 自动进树 | 无需处理 |
| `BasicTextField` 的值 | 进树（`EditableText`） | — |
| **`decorationBox` 里的占位符** | **完全不进树** | 手动补 `contentDescription` |
| 纯 `Box` 画的图形（如色点） | 不进树 | 若无信息量可忽略；有信息量要补语义 |
| 图标按钮 | 只有图标字形 | 补 `contentDescription` |

```kotlin
BasicTextField(
    value = value,
    onValueChange = onValueChange,
    modifier = Modifier.semantics {
        if (value.isEmpty()) contentDescription = "输入习惯名称"   // 补上，否则读屏用户不知道这里能输入
    },
)
```

**判据**：`uiautomator dump` 出来的树里能读到这条文案（`content-desc` 或 `text` 都算）。

## 四、状态提升与副作用

```kotlin
LaunchedEffect(today) {                 // 水合：一次
    habits = try { repo.load() ?: Domain.seed(today) }
             catch (e: Exception) { loadError = e.message; Domain.seed(today) }
}

LaunchedEffect(habits, hydrated) {      // 落盘：变更时
    if (!hydrated) return@LaunchedEffect
    val current = habits ?: return@LaunchedEffect
    saveError = try { withContext(Dispatchers.IO) { repo.save(current) }; null }
                catch (e: Exception) { e.message }
}
```

三条纪律：
1. effect 的 key 必须**覆盖全部输入**（漏 key = 拿到旧闭包）
2. `LaunchedEffect` 里 `await`/切换线程后不碰 `CompositionLocal` 之外的可变捕获
3. 错误必须落进 state 并渲染出来（红字），不许只 `println`

## 五、列表

```kotlin
LazyColumn(
    contentPadding = PaddingValues(start = 20.dp, top = 8.dp, end = 20.dp, bottom = 16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
) {
    item(key = "summary") { SummaryCard(sum) }
    items(list, key = { it.id }) { habit -> HabitRow(habit) }
}
```

- `key` 必须稳定（用业务 id，不要用 index）
- `spacedBy` 会给**所有相邻项**加间距，包括 header 与首项（这与 RN 的 `ItemSeparatorComponent` 不同，跨端对齐时要意识到）

## 六、点击与长按

```kotlin
@OptIn(ExperimentalFoundationApi::class)
Modifier.combinedClickable(onClick = {}, onLongClick = { … })
```

`combinedClickable` 目前仍需 `@OptIn`。嵌套点击（卡片内再放按钮）时，内层会优先消费——**这是期望行为**，但要在设备上验证一次。

## 七、样式禁用清单

- Composable 里出现 `Color(0xFF...)` 字面量
- `padding(16.dp)` 这类裸数值（应为 `Tokens.Spacing.lg`）
- `fontSize = 15.sp`
- 各处自己 `remember { }` 一个颜色去适配暗色（应由 token 层提供两套 L2）
- 用 `Modifier.offset` 硬调位置（改一处就全歪）
