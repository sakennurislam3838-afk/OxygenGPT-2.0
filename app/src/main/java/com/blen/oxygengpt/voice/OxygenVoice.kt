package com.blen.oxygengpt.voice

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

/** Offline-capable Android TTS when a compatible voice is installed on the device. */
class OxygenVoice(context: Context) : TextToSpeech.OnInitListener {
    private val appContext = context.applicationContext
    private var engine: TextToSpeech? = TextToSpeech(appContext, this)
    @Volatile private var ready = false

    override fun onInit(status: Int) {
        ready = status == TextToSpeech.SUCCESS
        if (ready) engine?.language = Locale("ru", "RU")
    }

    fun speak(text: String) {
        if (ready) engine?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "oxygen_reply")
    }

    fun stop() { engine?.stop() }

    fun release() {
        engine?.stop()
        engine?.shutdown()
        engine = null
        ready = false
    }
}
