package com.blen.oxygengpt.logic

sealed interface OxygenIntent {
    data class Remember(val text: String) : OxygenIntent
    data object Recall : OxygenIntent
    data object Greeting : OxygenIntent
    data object Help : OxygenIntent
    data class General(val text: String) : OxygenIntent
}

/** Small deterministic command layer; the language model can be attached behind this API later. */
object IntentRouter {
    fun route(input: String): OxygenIntent {
        val text = input.trim()
        val lower = text.lowercase()
        return when {
            lower.startsWith("запомни:") -> OxygenIntent.Remember(text.substringAfter(':').trim())
            lower.startsWith("запомни ") -> OxygenIntent.Remember(text.substringAfter(' ').trim())
            listOf("что ты помнишь", "покажи память", "моя память").any(lower::contains) -> OxygenIntent.Recall
            lower == "привет" || lower.startsWith("привет ") || lower == "здравствуй" -> OxygenIntent.Greeting
            lower == "/help" || lower == "помощь" -> OxygenIntent.Help
            else -> OxygenIntent.General(text)
        }
    }
}
