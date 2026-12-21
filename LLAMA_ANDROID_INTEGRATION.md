# OxygenGPT native llama.cpp integration

## Target behavior

- Keep the existing OxygenGPT web UI, chat history, UNI selector, voice controls, attachment picker and SearXNG UI.
- On Android, use a native llama.cpp runtime through a Capacitor plugin.
- Keep the existing WebLLM path only as a browser/PWA fallback until the native Android path is verified.
- Start downloading the Qwen3 GGUF automatically after the app opens. Report byte-based download progress, persist the model in app-private storage, validate the completed file, then load it with llama.cpp.
- Do not report "Qwen3 ready" until the native model load succeeds.
- If a download is interrupted, preserve the partial file only if the downloader supports safe HTTP Range resume; otherwise remove it and restart cleanly.
- Do not overwrite chat/session localStorage keys.

## Verified Qwen3 model download target

Use this exact GGUF artifact for the first Android build:

- Repository: `ggml-org/Qwen3-0.6B-GGUF`
- File: `Qwen3-0.6B-Q4_0.gguf`
- Direct HTTPS URL: `https://huggingface.co/ggml-org/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_0.gguf`
- Published size: 429 MB
- Published SHA-256: `da2572f16c06133561ce56accaa822216f2391ef4d37fba427801cd6736417d4`

The Android downloader must use the native app-private files directory, not browser Cache Storage or localStorage. It must stream bytes to disk (never hold the full 429 MB in JS memory), show progress from received bytes, support HTTP Range resume only after validating the server's range response and the partial file length, and verify the SHA-256 before making the file available to llama.cpp. If the hash does not match, delete the invalid file and show a retry state. The APK must not bundle the model weights.

## Why a native bridge is required

The current Android package is generated from a Capacitor web project. The current `app.js` uses WebLLM and expects the OpenAI-compatible streaming interface `engine.chat.completions.create()`. A native llama.cpp engine is not exposed to a WebView automatically. It needs an Android Capacitor plugin (Kotlin/Java) and a JNI/C++ binding to llama.cpp.

The upstream llama.cpp Android example is a native Android application, not a drop-in WebView plugin. Its model loading and token streaming APIs must be wrapped before the current chat UI can call them.

## Integration contract

The plugin should expose these JS methods:

- `getStatus()`: returns runtime availability, model file state and load state.
- `downloadModel({ url, fileName })`: downloads to app-private files and emits `downloadProgress` events with `bytesReceived`, `totalBytes` and `percent`.
- `loadModel({ path, contextSize })`: loads the verified GGUF through llama.cpp and emits `modelReady` only after successful initialization.
- `generate({ messages, maxTokens, temperature })`: returns a request ID and emits `token`, `complete` and `error` events.
- `stop({ requestId })`: requests cancellation of the active generation.
- `unloadModel()`: releases native memory when the app is shutting down or changing models.

## UI integration rules

1. Detect Android native runtime using Capacitor platform detection and plugin availability.
2. On Android, initialize the native plugin first; on ordinary browsers, retain the existing WebLLM path.
3. Display download progress separately from model initialization progress.
4. Keep the chat visible while Qwen3 downloads. Do not silently submit prompts to a fake or placeholder model.
5. Keep the composer disabled with a clear status until either the native Qwen3 model or the browser fallback is genuinely ready.
6. Map native token events into the existing assistant message bubble and preserve stop-button behavior.
7. Keep the current localStorage chat, memory, draft and search-server keys unchanged.

## Build requirements

- Android NDK and CMake are required to compile llama.cpp for `arm64-v8a`.
- The native plugin must package the compiled llama.cpp libraries and register with Capacitor.
- CI must build the native library before assembling the APK and fail if the JNI library or plugin registration is missing.
- The APK artifact must be tested on a real Android device; a successful web asset build alone is not proof that local inference works.

## Current implementation status

This file records the integration contract only. The current app still uses WebLLM; no native llama.cpp plugin is claimed to be installed or working yet. Keep the production `main` branch unchanged until the native bridge, model download, token streaming and Android build are all verified.
