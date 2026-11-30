package com.habitlab.app

import androidx.compose.foundation.background
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.habitlab.tokens.Tokens

/**
 * 文本样式直接从生成好的 token 取（字号/行高/字重），
 * 与 RN 侧 typography 一一对应，禁止在这里写裸数值。
 */
object HabitText {
    val display = TextStyle(
        fontSize = Tokens.Type.displaySize,
        lineHeight = Tokens.Type.displayLineHeight,
        fontWeight = FontWeight.Bold,
    )
    val title = TextStyle(
        fontSize = Tokens.Type.titleSize,
        lineHeight = Tokens.Type.titleLineHeight,
        fontWeight = FontWeight.SemiBold,
    )
    val body = TextStyle(
        fontSize = Tokens.Type.bodySize,
        lineHeight = Tokens.Type.bodyLineHeight,
        fontWeight = FontWeight.Normal,
    )
    val caption = TextStyle(
        fontSize = Tokens.Type.captionSize,
        lineHeight = Tokens.Type.captionLineHeight,
        fontWeight = FontWeight.Medium,
    )
}

@Composable
fun HabitLabTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            background = Tokens.Colors.bg,
            surface = Tokens.Colors.surface,
            primary = Tokens.Colors.accent,
            onSurface = Tokens.Colors.textPrimary,
        ),
    ) {
        content()
    }
}
