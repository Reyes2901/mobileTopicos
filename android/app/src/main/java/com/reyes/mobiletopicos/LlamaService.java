package com.reyes.mobiletopicos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.res.AssetManager;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;

public class LlamaService extends Service {
    private static final String TAG = "LlamaService";
    private static final String CHANNEL_ID = "llama_service_channel";
    private static final int NOTIFICATION_ID = 1001;
    private static final String MODEL_FILENAME = "qwen2.5-1.5b-instruct-q4_k_m.gguf";
    private static final String GRAMMAR_FILENAME = "erp_grammar.gbnf";

    private static final String EXTERNAL_MODEL_PATH = "/storage/emulated/0/Android/obb/com.reyes.mobiletopicos/"
            + MODEL_FILENAME;

    private Process serverProcess;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        Intent notificationIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this, 0, notificationIntent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Aura AI - Servidor QWEN")
                .setContentText("Iniciando motor de IA...")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();

        startForeground(NOTIFICATION_ID, notification);

        new Thread(() -> {
            try {
                // Forzar sobrescritura del grammar desde assets siempre
                copyGrammarFromAssets();

                File modeloPath = new File(EXTERNAL_MODEL_PATH);

                if (!modeloPath.exists()) {
                    Log.e(TAG, "❌ MODELO NO ENCONTRADO en: " + EXTERNAL_MODEL_PATH);
                    return;
                }

                Log.i(TAG, "✅ Modelo encontrado en: " + modeloPath.getAbsolutePath());

                File nativeLibDir = new File(getApplicationInfo().nativeLibraryDir);
                String serverBinPath = new File(nativeLibDir, "libllama_server.so").getAbsolutePath();

                Log.i(TAG, "🚀 Ejecutando: " + serverBinPath);

                ProcessBuilder pb = new ProcessBuilder(
        serverBinPath,
        "--model", modeloPath.getAbsolutePath(),
        "--port", "9999",
        "--ctx-size", "1024",           // Reducido de 2048 a 512
        "--threads", "2",              // Reducido de 4 a 2
        "--parallel", "1",             // Solo 1 slot en lugar de 4
        "--batch-size", "128",         // Lote más pequeño
        "--no-mmap",                   // Evita mapeo de memoria
        "--cache-ram", "0",            // Desactiva caché de prompt
        "--no-warmup"                  // Salta el calentamiento inicial
);

pb.redirectErrorStream(true);
pb.environment().put("LD_LIBRARY_PATH", getApplicationInfo().nativeLibraryDir);
pb.directory(getCacheDir());

                serverProcess = pb.start();
                Log.i(TAG, "🔥 ¡Proceso de comando inicializado en puerto 9999!");

                BufferedReader reader = new BufferedReader(
                        new InputStreamReader(serverProcess.getInputStream()));
                String line;
                while ((line = reader.readLine()) != null) {
                    Log.d(TAG, "[llama-server] " + line);
                    if (line.contains("listening") || line.contains("HTTP server listening")) {
                        Log.i(TAG, "✅✅✅ SERVIDOR LISTO EN http://localhost:9999 ✅✅✅");
                    }
                    if (line.contains("failed to parse grammar") || line.contains("error parsing grammar")) {
                        Log.e(TAG, "❌ ALERTA: El motor rechazó las reglas GBNF. Revisa la sintaxis del archivo.");
                    }
                }

                int exitCode = serverProcess.waitFor();
                Log.e(TAG, "💀 Servidor terminó con código: " + exitCode);

            } catch (Exception e) {
                Log.e(TAG, "❌ Error fatal: " + e.getMessage(), e);
            }
        }, "LlamaInitThread").start();
    }

    private void copyGrammarFromAssets() {
        File destFile = new File(getFilesDir(), GRAMMAR_FILENAME);
        try {
            AssetManager assetManager = getAssets();
            InputStream in = assetManager.open(GRAMMAR_FILENAME);
            
            // Abrir sin 'true' asegura limpiar el archivo viejo por completo antes de escribir
            FileOutputStream out = new FileOutputStream(destFile);

            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }

            in.close();
            out.close();

            Log.i(TAG, "🔄 Sincronización exitosa: " + GRAMMAR_FILENAME + " (" + destFile.length() + " bytes calculados)");
        } catch (IOException e) {
            Log.e(TAG, "❌ Error crítico copiando grammar: " + e.getMessage());
        }
    }

    @Override
    public void onDestroy() {
        if (serverProcess != null) {
            serverProcess.destroy();
            try {
                serverProcess.waitFor();
            } catch (InterruptedException e) {
                Log.e(TAG, "Error esperando proceso", e);
            }
            Log.i(TAG, "💀 Motor nativo apagado");
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Aura AI Service",
                    NotificationManager.IMPORTANCE_LOW);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}