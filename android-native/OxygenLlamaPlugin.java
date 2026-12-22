package com.blen.oxygengpt;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

@CapacitorPlugin(name = "OxygenLlama")
public class OxygenLlamaPlugin extends Plugin {
    private static final String MODEL = "Qwen3-0.6B-Q4_0.gguf";
    static { System.loadLibrary("oxygen_llama"); }
    private native boolean nativeLoad(String path);
    private native String nativeGenerate(String prompt);

    @PluginMethod
    public void initialize(PluginCall call) {
        new Thread(() -> {
            try {
                File target = new File(getContext().getFilesDir(), MODEL);
                if (!target.exists() || target.length() < 400_000_000L) {
                    try (java.io.InputStream in = getContext().getAssets().open("models/" + MODEL);
                         FileOutputStream out = new FileOutputStream(target)) {
                        byte[] buffer = new byte[1024 * 1024]; int n;
                        while ((n = in.read(buffer)) > 0) out.write(buffer, 0, n);
                    }
                }
                if (!nativeLoad(target.getAbsolutePath())) throw new IllegalStateException("llama.cpp не смог загрузить модель");
                String smokeTest = nativeGenerate("Ответь одним словом: готов");
                if (smokeTest == null || smokeTest.trim().isEmpty()) throw new IllegalStateException("Qwen3 загрузился, но тестовая генерация не прошла");
                showReadyNotification();
                JSObject result = new JSObject(); result.put("ready", true); result.put("message", "Qwen3 работает");
                call.resolve(result);
            } catch (Exception e) { call.reject("Ошибка запуска Qwen3: " + e.getMessage()); }
        }).start();
    }

    @PluginMethod
    public void generate(PluginCall call) {
        String prompt = call.getString("prompt");
        if (prompt == null || prompt.trim().isEmpty()) { call.reject("Пустой запрос"); return; }
        new Thread(() -> {
            try {
                JSObject result = new JSObject(); result.put("text", nativeGenerate(prompt)); call.resolve(result);
            } catch (Exception e) { call.reject("Ошибка генерации: " + e.getMessage()); }
        }).start();
    }

    private void showReadyNotification() {
        NotificationManager manager = (NotificationManager)getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
            new NotificationChannel("oxygen_model", "Oxygen UNI", NotificationManager.IMPORTANCE_DEFAULT));
        NotificationCompat.Builder builder = new NotificationCompat.Builder(getContext(), "oxygen_model")
            .setSmallIcon(getContext().getApplicationInfo().icon)
            .setContentTitle("Oxygen UNI").setContentText("Qwen3 работает")
            .setPriority(NotificationCompat.PRIORITY_DEFAULT).setAutoCancel(true);
        try { manager.notify(2048, builder.build()); } catch (SecurityException ignored) {}
    }
}
