package com.blen.oxygengpt.memory

import android.content.Context
import org.json.JSONArray

/** Device-local memory. Entries remain editable and deletable by the user. */
class MemoryRepository(context: Context) {
    private val prefs = context.getSharedPreferences("oxygen_local", Context.MODE_PRIVATE)

    @Synchronized
    fun all(): List<String> {
        val raw = prefs.getString(KEY, "[]") ?: "[]"
        return runCatching {
            val json = JSONArray(raw)
            buildList { for (i in 0 until json.length()) add(json.getString(i)) }
        }.getOrDefault(emptyList())
    }

    @Synchronized
    fun add(value: String): Boolean {
        val clean = value.trim()
        if (clean.isEmpty()) return false
        val entries = all().toMutableList()
        if (entries.any { it.equals(clean, ignoreCase = true) }) return false
        entries.add(clean)
        save(entries)
        return true
    }

    @Synchronized
    fun removeAt(index: Int): Boolean {
        val entries = all().toMutableList()
        if (index !in entries.indices) return false
        entries.removeAt(index)
        save(entries)
        return true
    }

    fun search(query: String, limit: Int = 8): List<String> {
        val terms = query.lowercase().split(Regex("\\W+")).filter { it.length > 2 }.toSet()
        if (terms.isEmpty()) return emptyList()
        return all().map { entry ->
            entry to terms.count { entry.lowercase().contains(it) }
        }.filter { it.second > 0 }.sortedByDescending { it.second }.take(limit).map { it.first }
    }

    private fun save(entries: List<String>) {
        val json = JSONArray()
        entries.forEach(json::put)
        prefs.edit().putString(KEY, json.toString()).apply()
    }

    private companion object { const val KEY = "memories" }
}
