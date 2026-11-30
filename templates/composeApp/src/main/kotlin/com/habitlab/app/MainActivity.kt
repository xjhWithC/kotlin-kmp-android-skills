package com.habitlab.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.habitlab.shared.HabitRepository
import com.habitlab.shared.PrefsStore
import com.habitlab.tokens.Tokens

class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightStatusBars = true

        val repo: HabitRepository = HabitRepository(PrefsStore(this))
        setContent {
            HabitLabTheme {
                HabitLabScreen(repo = repo)
            }
        }
    }
}
