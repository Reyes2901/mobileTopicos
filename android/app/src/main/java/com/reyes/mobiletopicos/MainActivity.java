package com.reyes.mobiletopicos;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "MainActivity";
    private static final int REQUEST_NOTIFICATION_PERMISSION = 2001;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // En Android 13+ (API 33) debemos pedir POST_NOTIFICATIONS en runtime
        // antes de poder iniciar un ForegroundService con notificación visible.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                Log.i(TAG, "🔔 Solicitando permiso POST_NOTIFICATIONS (Android 13+)...");
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                        REQUEST_NOTIFICATION_PERMISSION
                );
                // El servicio se iniciará en onRequestPermissionsResult
                return;
            }
        }

        // Si ya tenemos el permiso (o estamos en Android < 13), iniciar directamente
        startLlamaServiceDelayed();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode,
                                           @NonNull String[] permissions,
                                           @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQUEST_NOTIFICATION_PERMISSION) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                Log.i(TAG, "✅ Permiso POST_NOTIFICATIONS concedido");
            } else {
                Log.w(TAG, "⚠️ Permiso POST_NOTIFICATIONS denegado — el FGS podría fallar");
            }
            // Intentar iniciar el servicio de todas formas (en Android 14+ puede
            // funcionar con notificación silenciosa si el usuario denegó)
            startLlamaServiceDelayed();
        }
    }

    /**
     * Inicia LlamaService con un retraso de 2 segundos para evitar el
     * ForegroundServiceStartNotAllowedException que ocurre cuando se intenta
     * levantar un FGS demasiado temprano en el ciclo de vida de la Activity.
     */
    private void startLlamaServiceDelayed() {
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            try {
                Intent serviceIntent = new Intent(this, LlamaService.class);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(serviceIntent);
                } else {
                    startService(serviceIntent);
                }
                Log.i(TAG, "🚀 Intent de LlamaService enviado correctamente");
            } catch (Exception e) {
                Log.e(TAG, "❌ Error al iniciar LlamaService", e);
            }
        }, 2000);
    }
}