#include <jni.h>
#include <string>
#include <vector>
#include <android/log.h>
#include "llama.h"

static llama_model *g_model = nullptr;
static llama_context *g_ctx = nullptr;
static llama_sampler *g_sampler = nullptr;

extern "C" JNIEXPORT jboolean JNICALL
Java_com_blen_oxygengpt_OxygenLlamaPlugin_nativeLoad(JNIEnv *env, jobject, jstring jpath) {
    const char *path = env->GetStringUTFChars(jpath, nullptr);
    llama_backend_init();
    llama_model_params mp = llama_model_default_params();
    mp.use_mmap = true;
    g_model = llama_model_load_from_file(path, mp);
    env->ReleaseStringUTFChars(jpath, path);
    if (!g_model) return JNI_FALSE;
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = 2048;
    cp.n_batch = 512;
    cp.n_threads = 4;
    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) return JNI_FALSE;
    llama_sampler_chain_params sp = llama_sampler_chain_default_params();
    g_sampler = llama_sampler_chain_init(sp);
    llama_sampler_chain_add(g_sampler, llama_sampler_init_top_k(40));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_top_p(0.9f, 1));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_temp(0.7f));
    llama_sampler_chain_add(g_sampler, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));
    return JNI_TRUE;
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_blen_oxygengpt_OxygenLlamaPlugin_nativeGenerate(JNIEnv *env, jobject, jstring jprompt) {
    if (!g_model || !g_ctx || !g_sampler) return env->NewStringUTF("Модель не загружена.");
    const char *raw = env->GetStringUTFChars(jprompt, nullptr);
    std::string prompt = "<|im_start|>system\nТы Карим — локальный ИИ Oxygen UNI. Отвечай точно и по-русски, если пользователь пишет по-русски.<|im_end|>\n<|im_start|>user\n";
    prompt += raw;
    prompt += "<|im_end|>\n<|im_start|>assistant\n";
    env->ReleaseStringUTFChars(jprompt, raw);
    const llama_vocab *vocab = llama_model_get_vocab(g_model);
    int n = -llama_tokenize(vocab, prompt.c_str(), (int)prompt.size(), nullptr, 0, true, true);
    if (n <= 0) return env->NewStringUTF("Не удалось токенизировать запрос.");
    std::vector<llama_token> tokens(n);
    if (llama_tokenize(vocab, prompt.c_str(), (int)prompt.size(), tokens.data(), n, true, true) < 0)
        return env->NewStringUTF("Ошибка токенизации.");
    llama_memory_clear(llama_get_memory(g_ctx), true);
    llama_sampler_reset(g_sampler);
    llama_batch batch = llama_batch_get_one(tokens.data(), (int)tokens.size());
    if (llama_decode(g_ctx, batch) != 0) return env->NewStringUTF("Ошибка обработки запроса.");
    std::string answer;
    for (int i = 0; i < 220; ++i) {
        llama_token id = llama_sampler_sample(g_sampler, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, id)) break;
        char piece[256];
        int len = llama_token_to_piece(vocab, id, piece, sizeof(piece), 0, true);
        if (len > 0) answer.append(piece, len);
        llama_sampler_accept(g_sampler, id);
        llama_batch next = llama_batch_get_one(&id, 1);
        if (llama_decode(g_ctx, next) != 0) break;
    }
    return env->NewStringUTF(answer.c_str());
}
