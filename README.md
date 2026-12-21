# OxygenGPT 2.0 — BLEN

OxygenGPT is a local-first Android AI chat app. The Android APK embeds the native llama.cpp runtime and downloads the Qwen3-0.6B Q4_0 GGUF model only after the user presses the launch button.

## Model

- Model: ggml-org/Qwen3-0.6B-GGUF
- File: Qwen3-0.6B-Q4_0.gguf
- Download size: 428,970,080 bytes (about 429 MB)
- SHA-256: da2572f16c06133561ce56accaa822216f2391ef4d37fba427801cd6736417d4
- License: Apache-2.0
- Runtime: native llama.cpp, Android arm64-v8a
- Inference: on-device CPU inference; no hosted AI API is used for model generation.

The model file is not bundled into the APK. It is downloaded to app-private storage, checked for exact size and SHA-256, and then loaded by llama.cpp. Download progress is based on bytes actually received. The app does not invent a download speed or a total size.

## Android build

GitHub Actions builds the APK. The workflow checks out llama.cpp, generates the Capacitor Android project, installs the native JNI bridge, and builds the debug APK with the Android NDK.

The current native build targets arm64-v8a. The browser/PWA build does not include the native llama.cpp bridge and therefore cannot run the local GGUF model.

## Privacy and storage

The GGUF model is stored in the app's private files directory. Chat inference is local to the device. Downloading the model requires internet access once; Android may remove app data if the app is uninstalled or its storage is cleared.

Never commit API keys, private credentials, or large model weights to this repository.
