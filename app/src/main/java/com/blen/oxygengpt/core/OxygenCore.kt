package com.blen.oxygengpt.core

import android.content.Context
import com.blen.oxygengpt.ai.LocalModelEngine
import com.blen.oxygengpt.ai.UnavailableLocalModelEngine
import com.blen.oxygengpt.logic.IntentRouter
import com.blen.oxygengpt.logic.OxygenIntent
import com.blen.oxygengpt.memory.MemoryRepository

/** Coordinates the app's memory, command routing and model boundary. */
class OxygenCore(context: Context) {
    val memory = MemoryRepository(context.applicationContext)
    private val model: LocalModelEngine = UnavailableLocalModelEngine()

    fun respond(input: String): String = when (val intent = IntentRouter.route(input)) {
        is OxygenIntent.Remember -> {
            if (intent.text.isBlank()) "Уточни, что именно сохранить."
            else if (memory.add(intent.text)) "Сохранил в Книгу памяти: «${intent.text}»"
            else "Эта запись уже есть в Книге памяти."
        }
        OxygenIntent.Recall -> {
            val entries = memory.all()
            if (entries.isEmpty()) "Книга памяти пока пуста. Напиши: «Запомни: ...»"
            else "Вот записи из моей памяти:\\n" + entries.takeLast(12).joinToString("\\n") { "• $it" }
        }
        OxygenIntent.Greeting -> "Привет. OxygenGPT на связи. Я готов к работе."
        OxygenIntent.Help -> "Команды: «Запомни: ...», «Что ты помнишь?». Локальная AI-модель пока не подключена."
        is OxygenIntent.General -> if (model.isReady) {
            "Модель готова к подключению через Oxygen Core."
        } else {
            "Получил сообщение. Интерфейс, маршрутизация команд и локальная память работают; настоящая языковая модель ещё не подключена."
        }
    }
}
