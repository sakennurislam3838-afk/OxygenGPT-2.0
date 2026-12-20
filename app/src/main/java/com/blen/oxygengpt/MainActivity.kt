package com.blen.oxygengpt

import android.content.Context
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
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray

private val Night = Color(0xFF05080D)
private val Panel = Color(0xFF101923)
private val Cyan = Color(0xFF65DFFF)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { OxygenApp(applicationContext) } }
    }
}

private data class ChatMessage(val text: String, val fromUser: Boolean)

@Composable
private fun OxygenApp(context: Context) {
    val prefs = remember { context.getSharedPreferences("oxygen_local", Context.MODE_PRIVATE) }
    var screen by remember { mutableStateOf("chat") }
    var prompt by remember { mutableStateOf("") }
    var memoryInput by remember { mutableStateOf("") }
    val memories = remember {
        mutableStateListOf<String>().apply {
            val saved = prefs.getString("memories", "[]") ?: "[]"
            runCatching {
                val json = JSONArray(saved)
                for (i in 0 until json.length()) add(json.getString(i))
            }
        }
    }
    val messages = remember {
        mutableStateListOf<ChatMessage>().apply {
            add(ChatMessage("OxygenGPT запущен. Локальная память активна. AI-модель пока не подключена.", false))
        }
    }

    fun saveMemories() {
        val json = JSONArray()
        memories.forEach { json.put(it) }
        prefs.edit().putString("memories", json.toString()).apply()
    }

    fun sendMessage() {
        val text = prompt.trim()
        if (text.isEmpty()) return
        messages.add(ChatMessage(text, true))
        val lower = text.lowercase()
        val answer = when {
            lower.startsWith("запомни:") || lower.startsWith("запомни ") -> {
                val fact = text.substringAfter(if (lower.startsWith("запомни:")) ":" else "запомни").trim()
                if (fact.isNotBlank() && !memories.contains(fact)) {
                    memories.add(fact)
                    saveMemories()
                    "Сохранил в локальную книгу памяти: «$fact»"
                } else "Напиши, что именно нужно сохранить после слова «Запомни»."
            }
            lower.contains("что ты помнишь") || lower.contains("моя память") -> {
                if (memories.isEmpty()) "Пока книга памяти пуста. Напиши: «Запомни: ...»"
                else "Вот что сохранено:\n" + memories.takeLast(12).joinToString("\n") { "• $it" }
            }
            lower == "привет" || lower.startsWith("привет ") -> "Привет! Я OxygenGPT. Пока отвечаю в тестовом режиме — полноценное AI-ядро ещё впереди."
            else -> "Сообщение получено. Интерфейс и локальная память работают, но языковая модель ещё не подключена — поэтому я пока не могу дать полноценный AI-ответ."
        }
        messages.add(ChatMessage(answer, false))
        prompt = ""
    }

    Surface(Modifier.fillMaxSize(), color = Night) {
        Column(Modifier.fillMaxSize().padding(horizontal = 18.dp, vertical = 22.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Text("OXYGEN", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                    Text("BY BLEN  •  VERSION 2.0", color = Cyan.copy(alpha = .75f), fontSize = 9.sp, letterSpacing = 1.5.sp)
                }
                Text("LOCAL MODE", color = Color(0xFF8DA2B3), fontSize = 10.sp)
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NavigationChip("Чат", screen == "chat") { screen = "chat" }
                NavigationChip("Память · ${memories.size}", screen == "memory") { screen = "memory" }
            }
            if (screen == "chat") {
                Column(Modifier.weight(1f).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Spacer(Modifier.height(12.dp))
                    Orb()
                    Text("OxygenGPT", color = Color.White, fontSize = 25.sp, fontWeight = FontWeight.SemiBold)
                    Text("PERSONAL AI SYSTEM", color = Color(0xFF7D8998), fontSize = 9.sp, letterSpacing = 2.5.sp)
                    Spacer(Modifier.height(18.dp))
                    LazyColumn(Modifier.weight(1f).fillMaxWidth(), reverseLayout = false, verticalArrangement = Arrangement.Bottom) {
                        itemsIndexed(messages) { _, message ->
                            Surface(
                                color = if (message.fromUser) Color(0xFF15394A) else Panel,
                                shape = RoundedCornerShape(17.dp),
                                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                            ) {
                                Text(message.text, color = Color(0xFFE2EDF5), modifier = Modifier.padding(14.dp), fontSize = 13.sp)
                            }
                        }
                    }
                }
                OutlinedTextField(
                    value = prompt, onValueChange = { prompt = it },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text("Напиши OxygenGPT…", color = Color(0xFF778493)) },
                    shape = RoundedCornerShape(20.dp),
                    colors = TextFieldDefaults.colors(
                        focusedContainerColor = Panel, unfocusedContainerColor = Panel,
                        focusedTextColor = Color.White, unfocusedTextColor = Color.White,
                        focusedIndicatorColor = Cyan, unfocusedIndicatorColor = Color(0xFF263544)
                    )
                )
                Spacer(Modifier.height(8.dp))
                Button(onClick = { sendMessage() }, modifier = Modifier.fillMaxWidth().height(50.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF15394A)),
                    shape = RoundedCornerShape(17.dp)) { Text("Отправить", color = Color.White) }
            } else {
                Text("КНИГА ПАМЯТИ", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 22.dp))
                Text("Записи хранятся на этом устройстве.", color = Color(0xFF8A9AA8), fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp, bottom = 16.dp))
                OutlinedTextField(
                    value = memoryInput, onValueChange = { memoryInput = it },
                    modifier = Modifier.fillMaxWidth(), placeholder = { Text("Что сохранить в память?") },
                    shape = RoundedCornerShape(18.dp)
                )
                Button(onClick = {
                    val value = memoryInput.trim()
                    if (value.isNotEmpty()) { memories.add(value); saveMemories(); memoryInput = "" }
                }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF15394A))) { Text("Сохранить запись") }
                Spacer(Modifier.height(16.dp))
                if (memories.isEmpty()) Text("Пока здесь пусто.", color = Color(0xFF8A9AA8))
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    itemsIndexed(memories) { index, item ->
                        Surface(color = Panel, shape = RoundedCornerShape(15.dp), modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(item, color = Color(0xFFE2EDF5), modifier = Modifier.weight(1f), fontSize = 13.sp)
                                TextButton(onClick = { memories.removeAt(index); saveMemories() }) { Text("Удалить", color = Cyan) }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NavigationChip(label: String, selected: Boolean, onClick: () -> Unit) {
    TextButton(onClick = onClick, colors = ButtonDefaults.textButtonColors(
        containerColor = if (selected) Color(0xFF15394A) else Panel,
        contentColor = if (selected) Cyan else Color(0xFF9AAAB8)
    )) { Text(label, fontSize = 12.sp) }
}

@Composable
private fun Orb() {
    val transition = rememberInfiniteTransition(label = "orb")
    val pulse by transition.animateFloat(initialValue = .94f, targetValue = 1.06f,
        animationSpec = infiniteRepeatable(tween(1900, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "pulse")
    Box(contentAlignment = Alignment.Center, modifier = Modifier.size(166.dp)) {
        Box(Modifier.size(132.dp).scale(pulse * 1.2f).blur(27.dp)
            .background(Brush.radialGradient(listOf(Cyan.copy(alpha = .30f), Color.Transparent)), CircleShape))
        Box(Modifier.size(104.dp).scale(pulse).background(
            Brush.radialGradient(listOf(Color(0xFF263542), Color(0xFF080D13), Color.Black),
                center = androidx.compose.ui.geometry.Offset(.35f, .28f), radius = 180f), CircleShape))
    }
}
