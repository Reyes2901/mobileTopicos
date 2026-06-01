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
                // Copiar archivos desde assets si no existen
                copyFileFromAssets(MODEL_FILENAME);
                copyFileFromAssets(GRAMMAR_FILENAME);

                File nativeLibDir = new File(getApplicationInfo().nativeLibraryDir);
                String serverBinPath = new File(nativeLibDir, "libllama_server.so").getAbsolutePath();
                File modeloPath = new File(getFilesDir(), MODEL_FILENAME);
                File grammarPath = new File(getFilesDir(), GRAMMAR_FILENAME);

                Log.i(TAG, "🚀 Ejecutando: " + serverBinPath);
                Log.i(TAG, "🧠 Modelo: " + modeloPath.getAbsolutePath());
                Log.i(TAG, "📖 Grammar: " + grammarPath.getAbsolutePath());

                // Verificar que el grammar existe
                if (!grammarPath.exists()) {
                    Log.e(TAG, "❌ ARCHIVO GRAMMAR NO ENCONTRADO: " + grammarPath.getAbsolutePath());
                    return;
                }

                ProcessBuilder pb = new ProcessBuilder(
                        serverBinPath,
                        "-m", modeloPath.getAbsolutePath(),
                        "--grammar-file", grammarPath.getAbsolutePath(),
                        "--grammar", "root",
                        "--port", "9999",
                        "--host", "0.0.0.0",
                        "-c", "2048",
                        "--temp", "0.1",
                        "--top-p", "0.9",
                        "-ngl", "20",
                        "-b", "256",
                        "--threads", "4");

                pb.redirectErrorStream(true);
                pb.environment().put("LD_LIBRARY_PATH", getApplicationInfo().nativeLibraryDir);
                pb.directory(getCacheDir());

                serverProcess = pb.start();
                Log.i(TAG, "🔥 ¡MOTOR REAL LLAMA-SERVER CORRIENDO EN EL PUERTO 9999!");

                BufferedReader reader = new BufferedReader(
                        new InputStreamReader(serverProcess.getInputStream()));
                String line;
                while ((line = reader.readLine()) != null) {
                    Log.d(TAG, "[llama-server] " + line);
                    if (line.contains("listening") || line.contains("HTTP server listening")) {
                        Log.i(TAG, "✅✅✅ SERVIDOR LISTO EN http://localhost:9999 ✅✅✅");
                    }
                    if (line.contains("grammar") && line.contains("error")) {
                        Log.e(TAG, "❌ ERROR EN GRAMMAR: " + line);
                    }
                }

                int exitCode = serverProcess.waitFor();
                Log.e(TAG, "💀 Servidor terminó con código: " + exitCode);

            } catch (Exception e) {
                Log.e(TAG, "❌ Error fatal: " + e.getMessage(), e);
            }
        }, "LlamaInitThread").start();
    }

    private void copyFileFromAssets(String filename) {
        File destFile = new File(getFilesDir(), filename);

        // Si el archivo ya existe y tiene contenido, no copiar de nuevo
        if (destFile.exists() && destFile.length() > 0) {
            Log.i(TAG, "✅ Archivo ya existe: " + filename + " (" + destFile.length() + " bytes)");
            return;
        }

        try {
            AssetManager assetManager = getAssets();
            InputStream in = assetManager.open(filename);
            FileOutputStream out = new FileOutputStream(destFile);

            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
            }

            in.close();
            out.close();

            Log.i(TAG, "✅ Archivo copiado: " + filename + " (" + destFile.length() + " bytes)");
        } catch (IOException e) {
            Log.e(TAG, "❌ Error copiando archivo " + filename + ": " + e.getMessage());

            // Si el modelo no existe, mostrar mensaje claro
            if (filename.equals(MODEL_FILENAME)) {
                Log.e(TAG, "⚠️ MODELO NO ENCONTRADO. Descarga el archivo .gguf y colócalo en:");
                Log.e(TAG, "   " + destFile.getAbsolutePath());
            }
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