package com.blen.oxygengpt

import android.util.Log
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

@CapacitorPlugin(name = "LlamaCpp")
class LlamaCppPlugin : Plugin() {
    private val worker = Executors.newSingleThreadExecutor()
    private val modelName = "Qwen3-0.6B-Q4_0.gguf"
    private val modelUrl = "https://huggingface.co/ggml-org/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_0.gguf"
    private val expectedSha = "da2572f16c06133561ce56accaa822216f2391ef4d37fba427801cd6736417d4"
    private external fun nativeLoad(path: String, context: Int): Boolean
    private external fun nativeGenerate(prompt: String, maxTokens: Int, temperature: Float): String
    private external fun nativeStop()
    private var loaded = false

    fun onNativeToken(text: String) { val event = JSObject(); event.put("text", text); notifyListeners("token", event) }

    companion object { init { System.loadLibrary("oxygen_llama") } }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val file = File(bridge.context.filesDir, modelName)
        val ret = JSObject()
        ret.put("available", true)
        ret.put("downloaded", file.exists() && file.length() > 0)
        ret.put("bytes", if (file.exists()) file.length() else 0)
        ret.put("loaded", loaded)
        call.resolve(ret)
    }

    @PluginMethod
    fun downloadModel(call: PluginCall) {
        worker.execute {
            val target = File(context.filesDir, modelName)
            val part = File(context.filesDir, "$modelName.part")
            try {
                if (target.exists() && sha256(target) { checked, total -> emitVerificationProgress(checked, total) } == expectedSha) {
                    val done = JSObject(); done.put("path", target.absolutePath); done.put("cached", true); call.resolve(done); return@execute
                }
                target.delete()
                var offset = part.length()
                var connection = (URL(modelUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 20000; readTimeout = 60000
                    if (offset > 0) setRequestProperty("Range", "bytes=$offset-")
                }
                connection.connect()
                if (offset > 0 && (connection.responseCode != 206 || !(connection.getHeaderField("Content-Range") ?: "").startsWith("bytes $offset-"))) {
                    connection.disconnect(); part.delete(); offset = 0
                    connection = (URL(modelUrl).openConnection() as HttpURLConnection).apply { connectTimeout = 20000; readTimeout = 60000 }
                    connection.connect()
                }
                if (connection.responseCode !in 200..299) throw IllegalStateException("HTTP ${connection.responseCode}")
                val contentRange = connection.getHeaderField("Content-Range") ?: ""
                val rangeTotal = Regex("/([0-9]+)$").find(contentRange)?.groupValues?.get(1)?.toLongOrNull() ?: -1L
                val total = if (rangeTotal > 0) rangeTotal else connection.getHeaderFieldLong("Content-Length", -1L) + offset
                connection.inputStream.use { input ->
                    java.io.FileOutputStream(part, offset > 0).buffered().use { output ->
                        val buffer = ByteArray(256 * 1024); var received = offset
                        while (true) {
                            val n = input.read(buffer); if (n < 0) break
                            output.write(buffer, 0, n); received += n
                            val event = JSObject(); event.put("bytesReceived", received); event.put("totalBytes", total)
                            event.put("percent", if (total > 0) (received * 100 / total).toInt() else 0)
                            notifyListeners("downloadProgress", event)
                        }
                    }
                }
                connection.disconnect()
                if (sha256(part) { checked, total -> emitVerificationProgress(checked, total) } != expectedSha) throw IllegalStateException("SHA-256 модели не совпал; файл удалён")
                if (!part.renameTo(target)) throw IllegalStateException("Не удалось сохранить файл модели")
                val result = JSObject(); result.put("path", target.absolutePath); result.put("cached", false); call.resolve(result)
            } catch (e: Exception) {
                call.reject("Загрузка Qwen3: ${e.message}", e)
            }
        }
    }

    @PluginMethod
    fun loadModel(call: PluginCall) {
        worker.execute {
            try {
                val file = File(context.filesDir, modelName)
                if (!file.exists() || sha256(file) { checked, total -> emitVerificationProgress(checked, total) } != expectedSha) throw IllegalStateException("Файл модели отсутствует или не прошёл проверку")
                loaded = nativeLoad(file.absolutePath, call.getInt("contextSize", 2048) ?: 2048)
                if (!loaded) throw IllegalStateException("llama.cpp не смог загрузить GGUF")
                val result = JSObject(); result.put("loaded", true); call.resolve(result)
            } catch (e: Exception) { call.reject(e.message ?: "Ошибка загрузки модели", e) }
        }
    }

    @PluginMethod
    fun generate(call: PluginCall) {
        worker.execute {
            try {
                if (!loaded) throw IllegalStateException("Модель ещё не загружена")
                val prompt = call.getString("prompt") ?: throw IllegalArgumentException("Пустой запрос")
                val answer = nativeGenerate(prompt, call.getInt("maxTokens", 256) ?: 256, call.getDouble("temperature", 0.65)?.toFloat() ?: 0.65f)
                val result = JSObject(); result.put("text", answer); call.resolve(result)
            } catch (e: Exception) { call.reject(e.message ?: "Ошибка генерации", e) }
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) { nativeStop(); call.resolve() }

    private fun emitVerificationProgress(checked: Long, total: Long) {
        val event = JSObject()
        event.put("bytesChecked", checked)
        event.put("totalBytes", total)
        event.put("percent", if (total > 0) (checked * 100 / total).toInt() else 0)
        notifyListeners("verificationProgress", event)
    }

    private fun sha256(file: File, onProgress: ((Long, Long) -> Unit)? = null): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val total = file.length()
        var checked = 0L
        file.inputStream().buffered().use { input ->
            val buffer = ByteArray(1024 * 1024)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                digest.update(buffer, 0, n)
                checked += n
                onProgress?.invoke(checked, total)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
