package com.blen.oxygengpt

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val Night = Color(0xFF05080D)
private val Cyan = Color(0xFF65DFFF)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { OxygenHome() } }
    }
}

@Composable
private fun OxygenHome() {
    var prompt by remember { mutableStateOf("") }
    val messages = remember { mutableStateListOf("OxygenGPT готов. Локальное AI-ядро ещё подключается.") }

    Surface(modifier = Modifier.fillMaxSize(), color = Night) {
        Column(
            modifier = Modifier.fillMaxSize().padding(horizontal = 22.dp, vertical = 28.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("OXYGEN", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                Text("2.0  •  ANDROID", color = Cyan.copy(alpha = .8f), fontSize = 11.sp)
            }
            Spacer(Modifier.height(44.dp))
            Orb()
            Spacer(Modifier.height(30.dp))
            Text("OxygenGPT", color = Color.White, fontSize = 27.sp, fontWeight = FontWeight.SemiBold)
            Spacer(Modifier.height(7.dp))
            Text("PERSONAL AI SYSTEM", color = Color(0xFF7D8998), fontSize = 10.sp, letterSpacing = 3.sp)
            Spacer(Modifier.height(34.dp))
            Column(
                modifier = Modifier.weight(1f).fillMaxWidth(),
                verticalArrangement = Arrangement.Bottom
            ) {
                messages.takeLast(5).forEach { message ->
                    Surface(color = Color(0xFF111923), shape = RoundedCornerShape(18.dp), modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp)) {
                        Text(message, color = Color(0xFFDCE8F2), modifier = Modifier.padding(15.dp), fontSize = 14.sp)
                    }
                }
            }
            OutlinedTextField(
                value = prompt,
                onValueChange = { prompt = it },
                modifier = Modifier.fillMaxWidth(),
                placeholder = { Text("Напиши OxygenGPT…", color = Color(0xFF778493)) },
                shape = RoundedCornerShape(22.dp),
                colors = TextFieldDefaults.colors(
                    focusedContainerColor = Color(0xFF101720),
                    unfocusedContainerColor = Color(0xFF101720),
                    focusedTextColor = Color.White,
                    unfocusedTextColor = Color.White,
                    focusedIndicatorColor = Cyan,
                    unfocusedIndicatorColor = Color(0xFF263544)
                )
            )
            Spacer(Modifier.height(10.dp))
            Button(
                onClick = {
                    if (prompt.isNotBlank()) {
                        messages.add("Ты: $prompt")
                        messages.add("Ядро модели пока не подключено. Это стартовый интерфейс APK.")
                        prompt = ""
                    }
                },
                modifier = Modifier.fillMaxWidth().height(52.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF15394A)),
                shape = RoundedCornerShape(18.dp)
            ) { Text("Отправить", color = Color.White) }
        }
    }
}

@Composable
private fun Orb() {
    val transition = rememberInfiniteTransition(label = "orb")
    val pulse by transition.animateFloat(
        initialValue = .94f,
        targetValue = 1.06f,
        animationSpec = infiniteRepeatable(
            animation = tween(1900, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulse"
    )
    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(190.dp)) {
        Box(
            Modifier.size(142.dp).scale(pulse * 1.22f).blur(28.dp)
                .background(Brush.radialGradient(listOf(Cyan.copy(alpha = .30f), Color.Transparent)), CircleShape)
        )
        Box(
            Modifier.size(112.dp).scale(pulse)
                .background(
                    Brush.radialGradient(
                        colors = listOf(Color(0xFF263542), Color(0xFF080D13), Color.Black),
                        center = androidx.compose.ui.geometry.Offset(.35f, .28f),
                        radius = 180f
                    ),
                    CircleShape
                )
        )
    }
}
