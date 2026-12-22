package com.blen.oxygengpt;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "LlamaCpp")
public class LlamaCppPlugin extends Plugin {
    private static final long EXPECTED_BYTES = 428970080L;
    private static final String EXPECTED_SHA256 = "da2572f16c06133561ce56accaa822216f2391ef4d37fba427801cd6736417d4";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static volatile boolean modelLoaded = false;

    static { System.loadLibrary("oxygen_llama"); }
    private native boolean loadModelNative(String path);
    private static native boolean loadModelForServiceNative(String path);
    private native String generateNative(String prompt, int maxTokens);
    private native void releaseModelNative();
    private native void stopGenerationNative();


    public static boolean preloadBundledModel(Context context) throws Exception {
        System.loadLibrary("oxygen_llama");
        File folder = new File(context.getFilesDir(), "models");
        if (!folder.exists() && !folder.mkdirs()) throw new Exception("Не удалось создать папку модели.");
        File target = new File(folder, "Qwen3-0.6B-Q4_0.gguf");
        if (!target.exists() || target.length() != EXPECTED_BYTES || !EXPECTED_SHA256.equalsIgnoreCase(sha256(target))) {
            try (InputStream in = context.getAssets().open("models/Qwen3-0.6B-Q4_0.gguf");
                 FileOutputStream out = new FileOutputStream(target, false)) {
                byte[] buffer = new byte[1024 * 256];
                int count;
                while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                out.getFD().sync();
            }
        }
        if (target.length() != EXPECTED_BYTES || !EXPECTED_SHA256.equalsIgnoreCase(sha256(target))) {
            target.delete();
            throw new Exception("Проверка размера или SHA-256 Qwen3 не пройдена.");
        }
        boolean loaded = loadModelForServiceNative(target.getAbsolutePath());
        modelLoaded = loaded;
        return loaded;
    }

    @PluginMethod
    public void loadBundledModel(PluginCall call) {
        worker.execute(() -> {
            try {
                File folder = new File(getContext().getFilesDir(), "models");
                if (!folder.exists() && !folder.mkdirs()) throw new Exception("Не удалось создать папку модели.");
                File target = new File(folder, "Qwen3-0.6B-Q4_0.gguf");
                if (!target.exists() || target.length() != EXPECTED_BYTES || !EXPECTED_SHA256.equalsIgnoreCase(sha256(target))) {
                    try (InputStream in = getContext().getAssets().open("models/Qwen3-0.6B-Q4_0.gguf");
                         FileOutputStream out = new FileOutputStream(target, false)) {
                        byte[] buffer = new byte[1024 * 256];
                        int count;
                        while ((count = in.read(buffer)) != -1) out.write(buffer, 0, count);
                        out.getFD().sync();
                    }
                }
                if (target.length() != EXPECTED_BYTES) throw new Exception("Встроенный GGUF имеет неверный размер: " + target.length());
                if (!EXPECTED_SHA256.equalsIgnoreCase(sha256(target))) {
                    target.delete();
                    throw new Exception("SHA-256 встроенной модели не совпал.");
                }
                if (!loadModelNative(target.getAbsolutePath())) throw new Exception("llama.cpp не смог открыть встроенную модель.");
                modelLoaded = true;
                JSObject result = new JSObject();
                result.put("loaded", true);
                result.put("path", target.getAbsolutePath());
                result.put("bytes", target.length());
                call.resolve(result);
            } catch (Exception error) {
                modelLoaded = false;
                call.reject("Не удалось запустить встроенную Qwen3: " + error.getMessage(), error);
            }
        });
    }

    @PluginMethod
    public void downloadModel(PluginCall call) {
        String url = call.getString("url");
        String name = call.getString("fileName", "Qwen3-0.6B-Q4_0.gguf");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Требуется HTTPS-ссылка на GGUF-модель.");
            return;
        }
        worker.execute(() -> {
            HttpURLConnection connection = null;
            try {
                File folder = new File(getContext().getFilesDir(), "models");
                if (!folder.exists() && !folder.mkdirs()) throw new Exception("Не удалось создать папку модели.");
                File target = new File(folder, name);
                if (target.exists() && target.length() == EXPECTED_BYTES) {
                    if (EXPECTED_SHA256.equalsIgnoreCase(sha256(target))) {
                        JSObject cached = new JSObject();
                        cached.put("path", target.getAbsolutePath());
                        cached.put("cached", true);
                        call.resolve(cached);
                        return;
                    }
                    target.delete();
                }
                if (target.exists() && target.length() > EXPECTED_BYTES) target.delete();
                long existing = target.exists() ? target.length() : 0L;
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(20000);
                connection.setReadTimeout(45000);
                connection.setInstanceFollowRedirects(true);
                if (existing > 0) connection.setRequestProperty("Range", "bytes=" + existing + "-");
                int status = connection.getResponseCode();
                boolean append = status == HttpURLConnection.HTTP_PARTIAL && existing > 0;
                if (status != HttpURLConnection.HTTP_OK && !append) throw new Exception("Сервер модели вернул HTTP " + status);
                if (!append) existing = 0L;
                long responseLength = connection.getContentLengthLong();
                long total = append && responseLength > 0 ? existing + responseLength : responseLength;
                try (InputStream in = connection.getInputStream(); FileOutputStream out = new FileOutputStream(target, append)) {
                    byte[] buffer = new byte[1024 * 256];
                    long received = existing;
                    int count;
                    while ((count = in.read(buffer)) != -1) {
                        out.write(buffer, 0, count);
                        received += count;
                        JSObject progress = new JSObject();
                        progress.put("received", received);
                        progress.put("total", total > 0 ? total : EXPECTED_BYTES);
                        notifyListeners("downloadProgress", progress);
                    }
                    out.getFD().sync();
                }
                if (target.length() != EXPECTED_BYTES) throw new Exception("Размер GGUF не совпал: " + target.length() + " байт.");
                String actualHash = sha256(target);
                if (!EXPECTED_SHA256.equalsIgnoreCase(actualHash)) {
                    target.delete();
                    throw new Exception("SHA-256 не совпал. Повреждённый файл удалён.");
                }
                JSObject result = new JSObject();
                result.put("path", target.getAbsolutePath());
                result.put("cached", false);
                result.put("bytes", target.length());
                call.resolve(result);
            } catch (Exception error) {
                call.reject("Загрузка Qwen3 не завершена: " + error.getMessage(), error);
            } finally {
                if (connection != null) connection.disconnect();
            }
        });
    }

    @PluginMethod
    public void loadModel(PluginCall call) {
        String path = call.getString("path");
        if (path == null) { call.reject("Не указан путь к GGUF."); return; }
        worker.execute(() -> {
            try {
                modelLoaded = loadModelNative(path);
                if (!modelLoaded) throw new Exception("llama.cpp не смог открыть GGUF-модель.");
                JSObject result = new JSObject();
                result.put("loaded", true);
                call.resolve(result);
            } catch (Exception error) {
                modelLoaded = false;
                call.reject("Ошибка инициализации llama.cpp: " + error.getMessage(), error);
            }
        });
    }

    @PluginMethod
    public void generate(PluginCall call) {
        String prompt = call.getString("prompt");
        int maxTokens = call.getInt("maxTokens", 256);
        if (!modelLoaded) { call.reject("Модель Qwen3 ещё не загружена."); return; }
        if (prompt == null || prompt.trim().isEmpty()) { call.reject("Пустой запрос."); return; }
        worker.execute(() -> {
            try {
                String answer = generateNative(prompt, Math.max(1, Math.min(maxTokens, 512)));
                JSObject result = new JSObject();
                result.put("text", answer);
                call.resolve(result);
            } catch (Exception error) {
                call.reject("Ошибка генерации llama.cpp: " + error.getMessage(), error);
            }
        });
    }

    @PluginMethod
    public void stopGeneration(PluginCall call) {
        stopGenerationNative();
        call.resolve();
    }

    @PluginMethod
    public void releaseModel(PluginCall call) {
        worker.execute(() -> {
            releaseModelNative();
            modelLoaded = false;
            call.resolve();
        });
    }

    public void emitToken(String text) {
        JSObject event = new JSObject();
        event.put("text", text);
        notifyListeners("token", event);
    }

    private static String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[1024 * 256];
            int n;
            while ((n = in.read(buffer)) != -1) digest.update(buffer, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format(Locale.US, "%02x", b));
        return hex.toString();
    }
}
