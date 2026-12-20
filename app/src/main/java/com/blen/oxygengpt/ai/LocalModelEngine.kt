package com.blen.oxygengpt.ai

/**
 * Stable boundary for the future on-device language model.
 * This implementation intentionally reports that inference is not installed yet;
 * it never pretends a canned response came from an AI model.
 */
interface LocalModelEngine {
    val isReady: Boolean
    suspend fun generate(prompt: String, relevantMemories: List<String>): String
}

class UnavailableLocalModelEngine : LocalModelEngine {
    override val isReady: Boolean = false

    override suspend fun generate(prompt: String, relevantMemories: List<String>): String =
        "Локальная языковая модель ещё не подключена. Я сохранил интерфейс движка, чтобы подключить настоящую модель без переделки чата."
}
