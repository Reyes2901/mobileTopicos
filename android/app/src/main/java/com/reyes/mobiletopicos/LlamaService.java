package com.reyes.mobiletopicos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;

public class LlamaService extends Service {
    private static final String TAG = "LlamaService";
    private static final String CHANNEL_ID = "llama_service_channel";
    private static final int NOTIFICATION_ID = 1001;

    private Process serverProcess;
    private Thread watchdogThread;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        // 1. Mostrar la notificación fija obligatoria para Foreground Service
        Intent notificationIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this, 0, notificationIntent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Aura AI - Servidor QWEN")
                .setContentText("Cargando el motor nativo de llama.cpp...")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();

        startForeground(NOTIFICATION_ID, notification);

        // 2. Levantar el ejecutable real 'llama-server' camuflado en la carpeta nativa
        // Reemplaza TODO tu bloque try-catch dentro de onCreate() por este:
        File nativeLibDir = new File(getApplicationInfo().nativeLibraryDir);
        File sourceBin = new File(nativeLibDir, "libllama_server.so");

        try {
            File destBin = new File(getFilesDir(), "llama-server-bin");
            java.io.InputStream in = getAssets().open("libllama_server.so");
            java.io.FileOutputStream out = new java.io.FileOutputStream(destBin);
            byte[] buffer = new byte[8192];
            int length;
            while ((length = in.read(buffer)) > 0)
                out.write(buffer, 0, length);
            in.close();
            out.close();
            // Asegurar permisos
            destBin.setExecutable(true);
            String serverBinPath = destBin.getAbsolutePath();
            String modeloPath = "/storage/emulated/0/qwen2.5-1.5b-instruct-q4_k_m.gguf";

            Log.i(TAG, "🚀 Ejecutando desde ruta privada: " + serverBinPath);

            ProcessBuilder pb = new ProcessBuilder(
                    serverBinPath,
                    "-m", modeloPath,
                    "--port", "9999",
                    "--host", "0.0.0.0",
                    "--ctx-size", "2048",
                    "--threads", "4");

            pb.redirectErrorStream(true);
            pb.environment().put("LD_LIBRARY_PATH", getApplicationInfo().nativeLibraryDir);
            pb.directory(getCacheDir());

            serverProcess = pb.start();
            Log.i(TAG, "🔥 ¡MOTOR REAL LLAMA-SERVER CORRIENDO EN EL PUERTO 9999!");

            // Watchdog
            watchdogThread = new Thread(() -> {
                try (BufferedReader reader = new BufferedReader(
                        new InputStreamReader(serverProcess.getInputStream()))) {
                    String line;
                    while ((line = reader.readLine()) != null) {
                        Log.d(TAG, "[llama-server] " + line);
                    }
                } catch (Exception e) {
                    Log.w(TAG, "⚠️ Watchdog: error leyendo output", e);
                }
            });
            watchdogThread.setDaemon(true);
            watchdogThread.start();

        } catch (Exception e) {
            Log.e(TAG, "❌ Error fatal: " + e.getMessage(), e);
        }
    }

    @Override
    public void onDestroy() {
        // Matar el servidor nativo limpiamente
        if (serverProcess != null) {
            serverProcess.destroy();
            Log.i(TAG, "💀 Motor nativo apagado de la memoria");
        }
        if (watchdogThread != null) {
            watchdogThread.interrupt();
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
            channel.setDescription("Canal del motor real de inferencia con soporte GBNF");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
}