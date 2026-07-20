#include <jni.h>
#include <whisper.h>

#include <cstdint>
#include <cstring>
#include <fstream>
#include <string>
#include <vector>

static bool load_wav(const char *path, std::vector<float> &pcmf32, int &sample_rate) {
    std::ifstream file(path, std::ios::binary);
    if (!file.is_open()) {
        return false;
    }

    char riff[4];
    file.read(riff, 4);
    if (std::strncmp(riff, "RIFF", 4) != 0) {
        return false;
    }

    uint32_t riff_size;
    file.read(reinterpret_cast<char *>(&riff_size), 4);

    char wave[4];
    file.read(wave, 4);
    if (std::strncmp(wave, "WAVE", 4) != 0) {
        return false;
    }

    uint16_t audio_format = 0;
    uint16_t num_channels = 0;
    uint32_t wav_sample_rate = 0;
    uint16_t bits_per_sample = 0;
    std::vector<uint8_t> data_bytes;

    while (file.good()) {
        char chunk_id[4];
        file.read(chunk_id, 4);
        if (!file.good()) {
            break;
        }

        uint32_t chunk_size = 0;
        file.read(reinterpret_cast<char *>(&chunk_size), 4);
        if (!file.good()) {
            break;
        }

        if (std::strncmp(chunk_id, "fmt ", 4) == 0) {
            file.read(reinterpret_cast<char *>(&audio_format), 2);
            file.read(reinterpret_cast<char *>(&num_channels), 2);
            file.read(reinterpret_cast<char *>(&wav_sample_rate), 4);
            uint32_t byte_rate;
            uint16_t block_align;
            file.read(reinterpret_cast<char *>(&byte_rate), 4);
            file.read(reinterpret_cast<char *>(&block_align), 2);
            file.read(reinterpret_cast<char *>(&bits_per_sample), 2);
            if (chunk_size > 16) {
                file.seekg(chunk_size - 16, std::ios::cur);
            }
        } else if (std::strncmp(chunk_id, "data", 4) == 0) {
            data_bytes.resize(chunk_size);
            file.read(reinterpret_cast<char *>(data_bytes.data()), chunk_size);
        } else {
            file.seekg(chunk_size, std::ios::cur);
        }
    }

    if (audio_format != 1 || bits_per_sample != 16 || data_bytes.empty()) {
        return false;
    }

    sample_rate = static_cast<int>(wav_sample_rate);
    const size_t sample_count = data_bytes.size() / 2;
    pcmf32.resize(sample_count);

    for (size_t i = 0; i < sample_count; ++i) {
        int16_t sample = static_cast<int16_t>(
            data_bytes[i * 2] | (data_bytes[i * 2 + 1] << 8));
        pcmf32[i] = static_cast<float>(sample) / 32768.0f;
    }

    if (num_channels == 2) {
        std::vector<float> mono(sample_count / 2);
        for (size_t i = 0; i < mono.size(); ++i) {
            mono[i] = 0.5f * (pcmf32[i * 2] + pcmf32[i * 2 + 1]);
        }
        pcmf32 = std::move(mono);
    }

    return !pcmf32.empty();
}

static std::vector<float> resample_to_16k(const std::vector<float> &input, int input_rate) {
    constexpr int target_rate = 16000;
    if (input_rate == target_rate) {
        return input;
    }

    const double ratio = static_cast<double>(input_rate) / target_rate;
    const size_t out_len = static_cast<size_t>(input.size() / ratio);
    std::vector<float> output(out_len);

    for (size_t i = 0; i < out_len; ++i) {
        const double src_idx = i * ratio;
        const size_t idx = static_cast<size_t>(src_idx);
        const double frac = src_idx - idx;
        const float s0 = input[idx];
        const float s1 = input[std::min(idx + 1, input.size() - 1)];
        output[i] = static_cast<float>(s0 + frac * (s1 - s0));
    }

    return output;
}

extern "C" JNIEXPORT jlong JNICALL
Java_com_reyes_mobiletopicos_WhisperPlugin_initContext(JNIEnv *env, jobject /* thiz */,
                                                       jstring modelPath) {
    const char *path = env->GetStringUTFChars(modelPath, nullptr);
    whisper_context_params cparams = whisper_context_default_params();
    struct whisper_context *ctx = whisper_init_from_file_with_params(path, cparams);
    env->ReleaseStringUTFChars(modelPath, path);
    return reinterpret_cast<jlong>(ctx);
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_reyes_mobiletopicos_WhisperPlugin_transcribe(JNIEnv *env, jobject /* thiz */,
                                                      jlong ctxPtr, jstring wavPath) {
    struct whisper_context *ctx = reinterpret_cast<struct whisper_context *>(ctxPtr);
    const char *path = env->GetStringUTFChars(wavPath, nullptr);

    std::vector<float> pcmf32;
    int sample_rate = 0;
    if (!load_wav(path, pcmf32, sample_rate)) {
        env->ReleaseStringUTFChars(wavPath, path);
        return env->NewStringUTF("");
    }
    env->ReleaseStringUTFChars(wavPath, path);

    if (sample_rate != 16000) {
        pcmf32 = resample_to_16k(pcmf32, sample_rate);
    }

    whisper_full_params wparams = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    wparams.language = "es";
    wparams.translate = false;
    wparams.print_progress = false;
    wparams.print_realtime = false;
    wparams.print_timestamps = false;
    wparams.no_context = true;
    wparams.single_segment = false;

    if (whisper_full(ctx, wparams, pcmf32.data(), static_cast<int>(pcmf32.size())) != 0) {
        return env->NewStringUTF("");
    }

    std::string result;
    const int n_segments = whisper_full_n_segments(ctx);
    for (int i = 0; i < n_segments; ++i) {
        const char *segment = whisper_full_get_segment_text(ctx, i);
        if (segment != nullptr) {
            result += segment;
        }
    }

    return env->NewStringUTF(result.c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_com_reyes_mobiletopicos_WhisperPlugin_freeContext(JNIEnv * /* env */, jobject /* thiz */,
                                                       jlong ctxPtr) {
    whisper_free(reinterpret_cast<struct whisper_context *>(ctxPtr));
}
