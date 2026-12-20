package com.blen.oxygenuni

import android.app.Activity
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import com.arm.aichat.AiChat
import com.arm.aichat.InferenceEngine
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var engine: InferenceEngine
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    @Volatile private var modelReady = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this)
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = true
        webView.settings.allowContentAccess = false
        webView.webViewClient = WebViewClient()
        webView.webChromeClient = WebChromeClient()
        webView.addJavascriptInterface(OxygenBridge(), "OxygenNative")
        setContentView(webView)
        webView.loadUrl("file:///android_asset/www/index.html")

        scope.launch {
            try {
                engine = AiChat.getInferenceEngine(applicationContext)
                val state = engine.state.first {
                    it is InferenceEngine.State.Initialized || it is InferenceEngine.State.Error
                }
                if (state is InferenceEngine.State.Error) throw state.exception

                val modelDir = File(filesDir, "models").apply { mkdirs() }
                val modelFile = File(modelDir, MODEL_NAME)
                if (!modelFile.exists() || modelFile.length() < MIN_MODEL_BYTES) {
                    assets.open("models/$MODEL_NAME").use { input ->
                        FileOutputStream(modelFile).use { output -> input.copyTo(output) }
                    }
                }

                engine.loadModel(modelFile.absolutePath)
                engine.setSystemPrompt(
                    "You are OXYGEN UNI, an independent multilingual AI assistant created by BLEN. " +
                    "Answer clearly and helpfully in the user's language. Do not claim capabilities you do not have."
                )
                modelReady = true
                webView.post {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('oxygen-ai-ready'))", null
                    )
                }
            } catch (error: Exception) {
                val message = JSONObject.quote(error.message ?: "Не удалось загрузить локальную модель")
                webView.post {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('oxygen-ai-error',{detail:$message}))", null
                    )
                }
            }
        }
    }

    inner class OxygenBridge {
        @JavascriptInterface
        fun isReady(): Boolean = modelReady

        @JavascriptInterface
        fun chat(prompt: String, requestId: Int) {
            if (!modelReady) {
                deliver(requestId, "Модель ещё загружается. Подожди немного и попробуй снова.")
                return
            }
            scope.launch {
                val answer = try {
                    engine.sendUserPrompt(prompt, 256).toList().joinToString("")
                        .ifBlank { "Модель не вернула текст. Попробуй переформулировать запрос." }
                } catch (error: Exception) {
                    "Ошибка локального ИИ: " + (error.message ?: "неизвестная ошибка")
                }
                deliver(requestId, answer)
            }
        }

        private fun deliver(requestId: Int, answer: String) {
            val safe = JSONObject.quote(answer)
            webView.post {
                webView.evaluateJavascript(
                    "window.OxygenNativeResult && window.OxygenNativeResult($requestId,$safe)", null
                )
            }
        }
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }

    companion object {
        private const val MODEL_NAME = "Qwen3-0.6B-Q4_0.gguf"
        private const val MIN_MODEL_BYTES = 400_000_000L
    }
}
