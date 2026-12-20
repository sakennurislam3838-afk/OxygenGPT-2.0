# Third-party components

## llama.cpp
OXYGEN UNI uses the Android inference binding and native inference code from the
llama.cpp project (https://github.com/ggml-org/llama.cpp). The project is
distributed under the MIT License. The runtime source is fetched from the
upstream repository during the Android build.

## Qwen3-0.6B GGUF
The starter language model is Qwen3-0.6B-Q4_0.gguf from
https://huggingface.co/ggml-org/Qwen3-0.6B-GGUF and is distributed under the
Apache License 2.0. The model file is downloaded by the build workflow and
bundled into the APK. It is not an original BLEN-trained model.
