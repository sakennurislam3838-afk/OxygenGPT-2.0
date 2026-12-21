#include <jni.h>
#include <string>
#include <vector>
#include <atomic>
#include "llama.h"

static llama_model * g_model = nullptr;
static llama_context * g_ctx = nullptr;
static std::atomic<bool> g_stop{false};

extern "C" JNIEXPORT jboolean JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_nativeLoad(JNIEnv *env, jobject, jstring jpath, jint contextSize) {
    const char *path = env->GetStringUTFChars(jpath, nullptr);
    if (g_ctx) { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }
    llama_backend_init();
    auto mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    g_model = llama_model_load_from_file(path, mp);
    env->ReleaseStringUTFChars(jpath, path);
    if (!g_model) return JNI_FALSE;
    auto cp = llama_context_default_params();
    cp.n_ctx = static_cast<uint32_t>(contextSize);
    cp.n_batch = 512;
    cp.n_threads = 4;
    cp.n_threads_batch = 4;
    g_ctx = llama_init_from_model(g_model, cp);
    return g_ctx ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_nativeGenerate(JNIEnv *env, jobject thiz, jstring jprompt, jint maxTokens, jfloat temperature) {
    if (!g_model || !g_ctx) return env->NewStringUTF("Модель не загружена.");
    const char *raw = env->GetStringUTFChars(jprompt, nullptr);
    std::string prompt(raw); env->ReleaseStringUTFChars(jprompt, raw);
    const llama_vocab *vocab = llama_model_get_vocab(g_model);
    std::vector<llama_token> tokens(prompt.size() + 16);
    int n = llama_tokenize(vocab, prompt.c_str(), (int)prompt.size(), tokens.data(), (int)tokens.size(), true, true);
    if (n < 0) { tokens.resize(-n); n = llama_tokenize(vocab, prompt.c_str(), (int)prompt.size(), tokens.data(), (int)tokens.size(), true, true); }
    if (n <= 0) return env->NewStringUTF("Не удалось токенизировать запрос.");
    tokens.resize(n);
    llama_kv_cache_clear(g_ctx);
    llama_batch batch = llama_batch_get_one(tokens.data(), (int)tokens.size());
    if (llama_decode(g_ctx, batch) != 0) return env->NewStringUTF("Ошибка обработки запроса.");
    auto *sampler = llama_sampler_chain_init(llama_sampler_chain_default_params());
    llama_sampler_chain_add(sampler, llama_sampler_init_temp(temperature > 0 ? temperature : 0.65f));
    llama_sampler_chain_add(sampler, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));
    std::string output;
    g_stop = false;
    for (int i = 0; i < maxTokens && !g_stop; ++i) {
        llama_token id = llama_sampler_sample(sampler, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, id)) break;
        char piece[256];
        int len = llama_token_to_piece(vocab, id, piece, sizeof(piece), 0, true);
        if (len > 0) {
            output.append(piece, len);
            std::string tokenPiece(piece, len);
            jclass cls = env->GetObjectClass(thiz);
            jmethodID callback = env->GetMethodID(cls, "onNativeToken", "(Ljava/lang/String;)V");
            if (callback) {
                jstring jpiece = env->NewStringUTF(tokenPiece.c_str());
                env->CallVoidMethod(thiz, callback, jpiece);
                env->DeleteLocalRef(jpiece);
            }
            env->DeleteLocalRef(cls);
        }
        batch = llama_batch_get_one(&id, 1);
        if (llama_decode(g_ctx, batch) != 0) break;
    }
    llama_sampler_free(sampler);
    return env->NewStringUTF(output.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_com_blen_oxygengpt_LlamaCppPlugin_nativeStop(JNIEnv *, jobject) { g_stop = true; }
