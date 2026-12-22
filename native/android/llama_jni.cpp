#include <jni.h>
#include <algorithm>
#include <string>
#include <vector>
#include <mutex>
#include <atomic>
#include "llama.h"

static llama_model * g_model = nullptr;
static llama_context * g_ctx = nullptr;
static std::mutex g_mutex;
static std::atomic<bool> g_stop{false};

static void fill_batch(llama_batch_ext * batch, const llama_token * tokens, int32_t count, llama_pos start) {
    llama_batch_ext_clear(batch);
    for (int32_t i = 0; i < count; ++i) {
        const int32_t index = llama_batch_ext_add_token(batch, 0, tokens[i]);
        const llama_pos position = start + i;
        llama_batch_ext_set_pos(batch, index, &position);
    }
    llama_batch_ext_set_output_logits(batch, count - 1, true);
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_loadModelNative(JNIEnv * env, jobject, jstring path) {
    std::lock_guard<std::mutex> lock(g_mutex);
    if (g_model && g_ctx) return JNI_TRUE;
    if (g_ctx) { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }
    const char * file = env->GetStringUTFChars(path, nullptr);
    llama_backend_init();
    llama_model_params model_params = llama_model_default_params();
    model_params.n_gpu_layers = 0;
    g_model = llama_model_load_from_file(file, model_params);
    env->ReleaseStringUTFChars(path, file);
    if (!g_model) return JNI_FALSE;
    llama_context_params context_params = llama_context_default_params();
    context_params.n_ctx = 2048;
    context_params.n_batch = 512;
    g_ctx = llama_init_from_model(g_model, context_params);
    if (!g_ctx) { llama_model_free(g_model); g_model = nullptr; return JNI_FALSE; }
    return JNI_TRUE;
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_generateNative(JNIEnv * env, jobject thiz, jstring prompt, jint max_tokens) {
    std::lock_guard<std::mutex> lock(g_mutex);
    g_stop.store(false);
    if (!g_model || !g_ctx) return env->NewStringUTF("");
    const char * raw = env->GetStringUTFChars(prompt, nullptr);
    std::string input(raw);
    env->ReleaseStringUTFChars(prompt, raw);

    llama_memory_clear(llama_get_memory(g_ctx), true);
    const llama_vocab * vocab = llama_model_get_vocab(g_model);
    const int32_t needed = -llama_tokenize(vocab, input.c_str(), (int32_t) input.size(), nullptr, 0, true, true);
    if (needed <= 0 || needed >= 1900) return env->NewStringUTF("Запрос слишком длинный для текущего контекста.");
    std::vector<llama_token> tokens((size_t) needed);
    if (llama_tokenize(vocab, input.c_str(), (int32_t) input.size(), tokens.data(), needed, true, true) < 0)
        return env->NewStringUTF("Не удалось токенизировать запрос.");

    llama_batch_ext * batch = llama_batch_ext_init(g_ctx);
    if (!batch) return env->NewStringUTF("Не удалось создать batch.");
    fill_batch(batch, tokens.data(), needed, 0);
    if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) {
        llama_batch_ext_free(batch);
        return env->NewStringUTF("llama.cpp не смог обработать запрос.");
    }

    llama_sampler * sampler = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(sampler, llama_sampler_init_greedy());
    std::string output;
    jclass cls = env->GetObjectClass(thiz);
    jmethodID emit = env->GetMethodID(cls, "emitToken", "(Ljava/lang/String;)V");
    int32_t position = needed;
    const int32_t limit = std::max(1, std::min((int32_t) max_tokens, 512));
    for (int32_t i = 0; i < limit && !g_stop.load(); ++i) {
        const llama_token token = llama_sampler_sample(sampler, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, token)) break;
        char piece[256];
        const int32_t size = llama_token_to_piece(vocab, token, piece, sizeof(piece), 0, true);
        if (size > 0) {
            std::string fragment(piece, (size_t) size);
            output += fragment;
            if (emit) {
                jstring jfragment = env->NewStringUTF(fragment.c_str());
                env->CallVoidMethod(thiz, emit, jfragment);
                env->DeleteLocalRef(jfragment);
                if (env->ExceptionCheck()) env->ExceptionClear();
            }
        }
        fill_batch(batch, &token, 1, position++);
        if (llama_process(g_ctx, LLAMA_PROCESS_TYPE_DECODE, batch) != 0) break;
    }
    llama_sampler_free(sampler);
    llama_batch_ext_free(batch);
    return env->NewStringUTF(output.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_releaseModelNative(JNIEnv *, jobject) {
    std::lock_guard<std::mutex> lock(g_mutex);
    if (g_ctx) { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }
}

extern "C" JNIEXPORT void JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_stopGenerationNative(JNIEnv *, jobject) {
    g_stop.store(true);
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_loadModelForServiceNative(JNIEnv * env, jclass, jstring path) {
    return Java_com_blen_oxygengpt_LlamaCppPlugin_loadModelNative(env, nullptr, path);
}
