package com.blen.oxygengpt

import android.os.Bundle
import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import com.blen.oxygengpt.core.OxygenCore
import com.blen.oxygengpt.voice.OxygenVoice
import com.blen.oxygengpt.voice.OxygenSpeechInput

private val Night = Color(0xFF05080D)
private val Panel = Color(0xFF101923)
private val Cyan = Color(0xFF65DFFF)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { MaterialTheme { OxygenApp() } }
    }
}

private data class ChatMessage(val text: String, val fromUser: Boolean)

@Composable
private fun OxygenApp() {
    val context = androidx.compose.ui.platform.LocalContext.current
    val core = remember { OxygenCore(context) }
    val voice = remember { OxygenVoice(context) }
    var screen by remember { mutableStateOf("chat") }
    var prompt by remember { mutableStateOf("") }
    var memoryInput by remember { mutableStateOf("") }
    var lastReply by remember { mutableStateOf("OxygenGPT на связи.") }
    var speechStatus by remember { mutableStateOf("Нажми на облачко, чтобы поговорить") }
    var isListening by remember { mutableStateOf(false) }
    var speechInput by remember { mutableStateOf<OxygenSpeechInput?>(null) }
    val speechPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) { speechInput?.start(); isListening = true; speechStatus = "Слушаю тебя…" } else speechStatus = "Разрешение на микрофон не предоставлено"
    }
    var memories by remember { mutableStateOf(core.memory.all()) }
    val messages = remember {
        mutableStateListOf(
            ChatMessage("OxygenGPT 2.0 запущен. Ядро команд и локальная Книга памяти активны. Языковая модель ещё не подключена.", false)
        )
    }

    DisposableEffect(voice, speechInput) {
        onDispose { voice.release(); speechInput?.release() }
    }

    fun sendMessage() {
        val text = prompt.trim()
        if (text.isEmpty()) return
        messages.add(ChatMessage(text, true))
        val answer = core.respond(text)
        messages.add(ChatMessage(answer, false))
        lastReply = answer
        memories = core.memory.all()
        prompt = ""
    }

    Surface(Modifier.fillMaxSize(), color = Night) {
        Column(Modifier.fillMaxSize().padding(horizontal = 18.dp, vertical = 22.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Text("OXYGEN", color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                    Text("BY BLEN  •  VERSION 2.0", color = Cyan.copy(alpha = .75f), fontSize = 9.sp, letterSpacing = 1.5.sp)
                }
                Text("LOCAL CORE", color = Color(0xFF8DA2B3), fontSize = 10.sp)
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                NavigationChip("Чат", screen == "chat") { screen = "chat" }
                NavigationChip("Книга памяти · ${memories.size}", screen == "memory") { screen = "memory" }
            }
            if (screen == "chat") {
                Column(Modifier.weight(1f).fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    Spacer(Modifier.height(8.dp))
                    OxygenCloud(isListening = isListening, onClick = {
                        if (isListening) {
                            speechInput?.stop()
                            isListening = false
                            speechStatus = "Обработка речи…"
                        } else {
                            if (speechInput == null) speechInput = OxygenSpeechInput(context) { result, error ->
                                isListening = false
                                if (result != null) { prompt = result; speechStatus = "Речь распознана — проверь текст и нажми «Отправить»" }
                                else speechStatus = error ?: "Не удалось распознать речь"
                            }
                            if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                                speechInput?.start()
                                isListening = true
                                speechStatus = "Слушаю тебя…"
                            } else speechPermission.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    })
                    Text("OxygenGPT", color = Color.White, fontSize = 25.sp, fontWeight = FontWeight.SemiBold)
                    Text("PERSONAL AI SYSTEM", color = Color(0xFF7D8998), fontSize = 9.sp, letterSpacing = 2.5.sp)
                    Spacer(Modifier.height(12.dp))
                    LazyColumn(Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.Bottom) {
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
                Text(speechStatus, color = Color(0xFF8A9AA8), fontSize = 10.sp, modifier = Modifier.padding(start = 6.dp, bottom = 5.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { voice.speak(lastReply) }, modifier = Modifier.weight(1f).height(50.dp)) {
                        Text("ОЗВУЧИТЬ", color = Cyan)
                    }
                    Button(onClick = { sendMessage() }, modifier = Modifier.weight(1f).height(50.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF15394A)),
                        shape = RoundedCornerShape(17.dp)) { Text("Отправить", color = Color.White) }
                }
            } else {
                Text("КНИГА ПАМЯТИ", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 22.dp))
                Text("Записи хранятся на этом устройстве. Их можно удалить в любой момент.", color = Color(0xFF8A9AA8), fontSize = 12.sp, modifier = Modifier.padding(top = 5.dp, bottom = 16.dp))
                OutlinedTextField(
                    value = memoryInput, onValueChange = { memoryInput = it },
                    modifier = Modifier.fillMaxWidth(), placeholder = { Text("Что сохранить в память?") },
                    shape = RoundedCornerShape(18.dp)
                )
                Button(onClick = {
                    if (core.memory.add(memoryInput)) memories = core.memory.all()
                    memoryInput = ""
                }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF15394A))) { Text("Сохранить запись") }
                Spacer(Modifier.height(16.dp))
                if (memories.isEmpty()) Text("Пока здесь пусто.", color = Color(0xFF8A9AA8))
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    itemsIndexed(memories) { index, item ->
                        Surface(color = Panel, shape = RoundedCornerShape(15.dp), modifier = Modifier.fillMaxWidth()) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text(item, color = Color(0xFFE2EDF5), modifier = Modifier.weight(1f), fontSize = 13.sp)
                                TextButton(onClick = {
                                    core.memory.removeAt(index)
                                    memories = core.memory.all()
                                }) { Text("Удалить", color = Cyan) }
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

/** Minimal dark floating mascot with two cyan eyes; no mouth. */
@Composable
private fun OxygenCloud(isListening: Boolean, onClick: () -> Unit) {
    val transition = rememberInfiniteTransition(label = "oxygen-cloud")
    val pulse by transition.animateFloat(
        initialValue = if (isListening) 1.02f else .96f, targetValue = if (isListening) 1.10f else 1.04f,
        animationSpec = infiniteRepeatable(tween(1800, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "cloud-pulse"
    )
    Box(Modifier.size(166.dp).clickable(onClick = onClick), contentAlignment = Alignment.Center) {
        Box(
            Modifier.size(132.dp).scale(pulse * 1.2f).blur(28.dp)
                .background(Brush.radialGradient(listOf(Cyan.copy(alpha = if (isListening) .58f else .27f), Color.Transparent)), CircleShape)
        )
        Box(
            Modifier.size(108.dp).scale(pulse)
                .background(Brush.radialGradient(listOf(Color(0xFF263542), Color(0xFF080D13), Color.Black)), CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Row(horizontalArrangement = Arrangement.spacedBy(19.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(9.dp).background(Cyan, CircleShape).blur(.4.dp))
                Box(Modifier.size(9.dp).background(Cyan, CircleShape).blur(.4.dp))
            }
        }
    }
}
