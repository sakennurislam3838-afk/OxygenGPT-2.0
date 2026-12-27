package com.blen.oxygengpt

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileOutputStream

@CapacitorPlugin(name = "OxygenLlama")
class OxygenLlamaPlugin : Plugin() {
    private external fun nativeLoad(path: String): Boolean
    private external fun nativeGenerate(prompt: String): String

    companion object {
        init { System.loadLibrary("oxygen_llama") }
        const val MODEL = "Qwen3-0.6B-Q4_0.gguf"
    }

    @PluginMethod
    fun initialize(call: PluginCall) {
        Thread {
            try {
                val target = File(context.filesDir, MODEL)
                if (!target.exists() || target.length() < 400_000_000L) {
                    context.assets.open("models/$MODEL").use { input ->
                        FileOutputStream(target).use { output -> input.copyTo(output) }
                    }
                }
                val ok = nativeLoad(target.absolutePath)
                if (ok) {
                    showReadyNotification()
                    call.resolve(JSObject().put("ready", true).put("message", "Qwen3 работает"))
                } else call.reject("llama.cpp не смог загрузить Qwen3 GGUF")
            } catch (e: Exception) { call.reject("Ошибка запуска Qwen3: ${e.message}") }
        }.start()
    }

    @PluginMethod
    fun generate(call: PluginCall) {
        val prompt = call.getString("prompt") ?: return call.reject("Пустой запрос")
        Thread {
            try { call.resolve(JSObject().put("text", nativeGenerate(prompt))) }
            catch (e: Exception) { call.reject("Ошибка генерации: ${e.message}") }
        }.start()
    }

    private fun showReadyNotification() {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
            NotificationChannel("oxygen_model", "Oxygen UNI", NotificationManager.IMPORTANCE_DEFAULT)
        )
        val notification = NotificationCompat.Builder(context, "oxygen_model")
            .setSmallIcon(context.applicationInfo.icon)
            .setContentTitle("Oxygen UNI")
            .setContentText("Qwen3 работает")
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true).build()
        try { manager.notify(2048, notification) } catch (_: SecurityException) { }
    }
}
