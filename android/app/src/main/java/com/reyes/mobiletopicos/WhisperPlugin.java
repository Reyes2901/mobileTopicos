package com.reyes.mobiletopicos;

import android.content.res.AssetManager;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;

@CapacitorPlugin(name = "Whisper")
public class WhisperPlugin extends Plugin {

    private static final String TAG = "WhisperPlugin";
    private static final String MODEL_ASSET_PATH = "models/ggml-base.bin";
    private static final String MODEL_FILENAME = "ggml-base.bin";

    static {
        System.loadLibrary("whisper");
    }

    private native long initContext(String modelPath);

    private native String transcribe(long ctx, String wavPath);

    private native void freeContext(long ctx);

    @PluginMethod
    public void copyModelFromAssets(PluginCall call) {
        getBridge().execute(() -> {
            try {
                File modelsDir = new File(getContext().getFilesDir(), "models");
                if (!modelsDir.exists() && !modelsDir.mkdirs()) {
                    call.reject("Failed to create models directory");
                    return;
                }

                File destFile = new File(modelsDir, MODEL_FILENAME);
                copyAssetFile(MODEL_ASSET_PATH, destFile);

                JSObject ret = new JSObject();
                ret.put("modelPath", destFile.getAbsolutePath());
                call.resolve(ret);
            } catch (Exception e) {
                Log.e(TAG, "copyModelFromAssets failed", e);
                call.reject(e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void transcribe(PluginCall call) {
        String audioPath = call.getString("audioPath");
        String modelPath = call.getString("modelPath");

        if (audioPath == null || audioPath.isEmpty()) {
            call.reject("audioPath is required");
            return;
        }

        getBridge().execute(() -> {
            long ctx = 0;
            try {
                String resolvedModelPath = modelPath;
                if (resolvedModelPath == null || resolvedModelPath.isEmpty()) {
                    File defaultModel = new File(
                            getContext().getFilesDir(),
                            "models/" + MODEL_FILENAME);
                    resolvedModelPath = defaultModel.getAbsolutePath();
                }

                File audioFile = resolveAudioFile(audioPath);
                if (!audioFile.exists()) {
                    call.reject("Audio file not found: " + audioPath);
                    return;
                }

                ctx = initContext(resolvedModelPath);
                if (ctx == 0) {
                    call.reject("Failed to init whisper context");
                    return;
                }

                String text = transcribe(ctx, audioFile.getAbsolutePath());
                JSObject ret = new JSObject();
                ret.put("text", text != null ? text.trim() : "");
                call.resolve(ret);
            } catch (Exception e) {
                Log.e(TAG, "transcribe failed", e);
                call.reject(e.getMessage(), e);
            } finally {
                if (ctx != 0) {
                    freeContext(ctx);
                }
            }
        });
    }

    private File resolveAudioFile(String audioPath) {
        String normalized = audioPath;
        if (normalized.startsWith("file://")) {
            normalized = normalized.replace("file://", "");
        }

        File file = new File(normalized);
        if (file.exists()) {
            return file;
        }

        file = new File(getContext().getCacheDir(), normalized);
        if (file.exists()) {
            return file;
        }

        file = new File(getContext().getFilesDir(), normalized);
        return file;
    }

    private void copyAssetFile(String assetPath, File destFile) throws IOException {
        AssetManager assetManager = getContext().getAssets();
        try (InputStream in = assetManager.open(assetPath);
                FileOutputStream out = new FileOutputStream(destFile)) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }
        }
        Log.i(TAG, "Model copied to " + destFile.getAbsolutePath() + " (" + destFile.length() + " bytes)");
    }
}
