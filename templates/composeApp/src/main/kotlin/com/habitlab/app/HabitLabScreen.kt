package com.habitlab.app

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.habitlab.shared.ColorKey
import com.habitlab.shared.Domain
import com.habitlab.shared.Habit
import com.habitlab.shared.HabitRepository
import com.habitlab.shared.Summary
import com.habitlab.tokens.Tokens
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val cardShape = RoundedCornerShape(Tokens.Radius.lg)
private val dayCellShape = RoundedCornerShape(Tokens.Components.dayCellRadius)
private val inputShape = RoundedCornerShape(Tokens.Radius.md)
private val checkSize = Tokens.Spacing.huge + Tokens.Spacing.md // 44dp

private fun colorOf(key: ColorKey): Color = when (key) {
    ColorKey.BLUE -> Tokens.Habit.blue
    ColorKey.GREEN -> Tokens.Habit.green
    ColorKey.ORANGE -> Tokens.Habit.orange
    ColorKey.PURPLE -> Tokens.Habit.purple
    ColorKey.AMBER -> Tokens.Habit.amber
}

@Composable
fun HabitLabScreen(repo: HabitRepository) {
    val today = remember { Domain.today() }

    var habits by remember { mutableStateOf<List<Habit>?>(null) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var saveError by remember { mutableStateOf<String?>(null) }
    var hydrated by remember { mutableStateOf(false) }
    var draft by remember { mutableStateOf("") }
    var pendingDelete by remember { mutableStateOf<Habit?>(null) }

    // 首次水合：无数据 → 种子；坏数据 → 报错并回落种子（异常必须可见）
    LaunchedEffect(today) {
        try {
            habits = repo.load() ?: Domain.seed(today)
        } catch (e: Exception) {
            loadError = e.message ?: e.toString()
            habits = Domain.seed(today)
        } finally {
            hydrated = true
        }
    }

    // 变更即落盘（IO 线程），失败写进 saveError
    LaunchedEffect(habits, hydrated) {
        if (!hydrated) return@LaunchedEffect
        val current = habits ?: return@LaunchedEffect
        saveError = try {
            withContext(Dispatchers.IO) { repo.save(current) }
            null
        } catch (e: Exception) {
            e.message ?: e.toString()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Tokens.Colors.bg)
            .statusBarsPadding(),
    ) {
        Header(today = today)

        (loadError ?: saveError)?.let { msg ->
            Text(
                text = if (loadError != null) "读取失败：$msg" else "保存失败：$msg",
                style = HabitText.caption,
                color = Tokens.Colors.danger,
                modifier = Modifier.padding(horizontal = Tokens.Spacing.xl, vertical = 0.dp)
                    .padding(bottom = Tokens.Spacing.sm),
            )
        }

        val list = habits
        if (list == null) {
            Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = Tokens.Colors.accent)
            }
        } else {
            val sum = remember(list) { Domain.summary(list, today) }
            val days = remember(today) { Domain.weekWindow(today) }

            LazyColumn(
                modifier = Modifier.weight(1f),
                contentPadding = PaddingValues(
                    start = Tokens.Spacing.xl,
                    top = Tokens.Spacing.sm,
                    end = Tokens.Spacing.xl,
                    bottom = Tokens.Spacing.lg,
                ),
                verticalArrangement = Arrangement.spacedBy(Tokens.Spacing.md),
            ) {
                item(key = "summary") { SummaryCardView(sum) }
                if (list.isEmpty()) {
                    item(key = "empty") {
                        Text(
                            text = "还没有习惯，先加一个吧",
                            style = HabitText.body,
                            color = Tokens.Colors.textSecondary,
                            modifier = Modifier.fillMaxWidth().padding(top = Tokens.Spacing.huge),
                        )
                    }
                }
                items(list, key = { it.id }) { habit ->
                    HabitRowView(
                        habit = habit,
                        days = days,
                        today = today,
                        onToggle = {
                            habits = habits?.map { if (it.id == habit.id) Domain.toggle(it, today) else it }
                        },
                        onLongClick = { pendingDelete = habit },
                    )
                }
            }
        }

        AddBar(
            value = draft,
            onValueChange = { draft = it },
            onAdd = {
                val name = draft.trim()
                if (name.isNotEmpty()) {
                    val current = habits ?: emptyList()
                    val keys = ColorKey.entries
                    habits = current + Habit(
                        id = "h_${System.currentTimeMillis()}",
                        name = name,
                        colorKey = keys[current.size % keys.size],
                        targetPerWeek = 5,
                        checkins = emptyList(),
                    )
                    draft = ""
                }
            },
        )
    }

    pendingDelete?.let { victim ->
        AlertDialog(
            onDismissRequest = { pendingDelete = null },
            title = { Text("删除习惯") },
            text = { Text("确定要删除「${victim.name}」吗？") },
            confirmButton = {
                TextButton(onClick = {
                    habits = habits?.filter { it.id != victim.id }
                    pendingDelete = null
                }) { Text("删除", color = Tokens.Colors.danger) }
            },
            dismissButton = {
                TextButton(onClick = { pendingDelete = null }) { Text("取消") }
            },
        )
    }
}

@Composable
private fun Header(today: String) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(
                start = Tokens.Spacing.xl,
                end = Tokens.Spacing.xl,
                top = Tokens.Spacing.md,
                bottom = Tokens.Spacing.sm,
            ),
    ) {
        Text(
            text = "HABITLAB",
            style = HabitText.caption,
            color = Tokens.Colors.textSecondary,
            letterSpacing = 2.sp,
        )
        Text(
            text = "今天 · ${Domain.prettyDate(today)}",
            style = HabitText.display,
            color = Tokens.Colors.textPrimary,
            modifier = Modifier.padding(top = Tokens.Spacing.xs),
        )
    }
}

@Composable
private fun SummaryCardView(sum: Summary) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(Tokens.Colors.accentSoft, cardShape)
            .padding(Tokens.Spacing.lg),
        verticalAlignment = Alignment.Bottom,
    ) {
        Column(Modifier.weight(1f)) {
            Text("今日完成", style = HabitText.caption, color = Tokens.Colors.textSecondary)
            Text(
                text = "${sum.doneToday}/${sum.total}",
                style = HabitText.display,
                color = Tokens.Colors.textPrimary,
                modifier = Modifier.padding(top = Tokens.Spacing.xs),
            )
        }
        Column(horizontalAlignment = Alignment.End) {
            Text("最佳连续", style = HabitText.caption, color = Tokens.Colors.textSecondary)
            Text(
                text = "${sum.bestStreak}",
                style = HabitText.display,
                color = Tokens.Colors.accent,
                modifier = Modifier.padding(top = Tokens.Spacing.xs),
            )
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun HabitRowView(
    habit: Habit,
    days: List<String>,
    today: String,
    onToggle: () -> Unit,
    onLongClick: () -> Unit,
) {
    val done = habit.checkins.contains(today)
    val streak = Domain.streak(habit, today)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .shadow(elevation = 2.dp, shape = cardShape, clip = false)
            .background(Tokens.Colors.surface, cardShape)
            .combinedClickable(onClick = {}, onLongClick = onLongClick)
            .padding(Tokens.Spacing.lg),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(Tokens.Components.dotSize)
                    .background(colorOf(habit.colorKey), CircleShape),
            )
            Spacer(Modifier.width(Tokens.Spacing.md))
            Column(Modifier.weight(1f)) {
                Text(
                    text = habit.name,
                    style = HabitText.title,
                    color = Tokens.Colors.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = "每周 ${habit.targetPerWeek} 次",
                    style = HabitText.caption,
                    color = Tokens.Colors.textSecondary,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
            Box(
                modifier = Modifier
                    .size(checkSize)
                    .clip(CircleShape)
                    .background(if (done) Tokens.Colors.accent else Color.Transparent)
                    .border(
                        width = 1.5.dp,
                        color = if (done) Tokens.Colors.accent else Tokens.Colors.border,
                        shape = CircleShape,
                    )
                    .clickable { onToggle() },
                contentAlignment = Alignment.Center,
            ) {
                if (done) {
                    Text(
                        text = "✓",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = Tokens.Colors.onAccent,
                    )
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = Tokens.Spacing.md),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            WeekStripView(days = days, checkins = habit.checkins)
            Text(
                text = "连续 $streak 天",
                style = HabitText.caption,
                color = if (streak > 0) Tokens.Colors.streak else Tokens.Colors.textSecondary,
            )
        }
    }
}

@Composable
private fun WeekStripView(days: List<String>, checkins: List<String>) {
    val set = checkins.toSet()
    val today = days.last()
    Row(horizontalArrangement = Arrangement.spacedBy(Tokens.Components.dayCellGap)) {
        days.forEach { day ->
            val done = set.contains(day)
            val bg = when {
                done -> Tokens.Colors.accent
                day == today -> Tokens.Colors.accentSoft
                else -> Tokens.Colors.border
            }
            Box(
                Modifier
                    .size(Tokens.Components.dayCellSize)
                    .background(bg, dayCellShape),
            )
        }
    }
}

@Composable
private fun AddBar(
    value: String,
    onValueChange: (String) -> Unit,
    onAdd: () -> Unit,
) {
    val enabled = value.trim().isNotEmpty()
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(Tokens.Colors.surface)
            .navigationBarsPadding()
            .imePadding(),
    ) {
        HorizontalDivider(thickness = 1.dp, color = Tokens.Colors.border)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(
                    horizontal = Tokens.Spacing.xl,
                    vertical = Tokens.Spacing.md,
                ),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(checkSize)
                    .background(Tokens.Colors.bg, inputShape)
                    .padding(horizontal = Tokens.Spacing.md),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (value.isEmpty()) {
                    Text(
                        text = "添加一个新习惯…",
                        style = HabitText.body,
                        color = Tokens.Colors.textSecondary,
                    )
                }
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = true,
                    textStyle = HabitText.body.copy(color = Tokens.Colors.textPrimary),
                    cursorBrush = SolidColor(Tokens.Colors.accent),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { onAdd() }),
                    modifier = Modifier
                        .fillMaxWidth()
                        .semantics {
                            // decorationBox 里的占位符对无障碍树不可见，显式补一条（否则读屏用户不知道这里能输入什么）
                            if (value.isEmpty()) contentDescription = "添加一个新习惯…"
                        },
                )
            }
            Spacer(Modifier.width(Tokens.Spacing.md))
            Box(
                modifier = Modifier
                    .height(checkSize)
                    .background(
                        if (enabled) Tokens.Colors.accent else Tokens.Colors.border,
                        inputShape,
                    )
                    .clickable(enabled = enabled) { onAdd() }
                    .padding(horizontal = Tokens.Spacing.xl),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "添加",
                    style = HabitText.body.copy(fontWeight = FontWeight.SemiBold),
                    color = if (enabled) Tokens.Colors.onAccent else Tokens.Colors.textSecondary,
                )
            }
        }
    }
}
