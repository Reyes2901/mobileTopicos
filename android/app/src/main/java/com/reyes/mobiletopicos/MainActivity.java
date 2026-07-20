package com.reyes.mobiletopicos;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;

import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "MainActivity";
    private static final int REQUEST_NOTIFICATION_PERMISSION = 2001;
    private static final int REQUEST_MICROPHONE_PERMISSION = 2002;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WhisperPlugin.class);
        super.onCreate(savedInstanceState);
        this.bridge.getWebView().getSettings().setJavaScriptEnabled(true);
        // CONFIGURACIÓN CRÍTICA: Otorgar permisos de hardware al WebView (JS/React)
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setWebChromeClient(new WebChromeClient() {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            Log.i(TAG, "🌐 WebView solicitando accesos de hardware: "
                                    + java.util.Arrays.toString(request.getResources()));
                            // Otorga los permisos requeridos (Micrófono, etc.) dentro del ambiente Web
                            request.grant(request.getResources());
                        }
                    });
                }
            });
        }

        // Solicitar permiso de micrófono al sistema operativo
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (ContextCompat.checkSelfPermission(this,
                    Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                Log.i(TAG, "🎤 Solicitando permiso de micrófono...");
                ActivityCompat.requestPermissions(
                        this,
                        new String[] { Manifest.permission.RECORD_AUDIO },
                        REQUEST_MICROPHONE_PERMISSION);
            }
        }

        // En Android 13+ (API 33) pedir POST_NOTIFICATIONS
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this,
                    Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                Log.i(TAG, "🔔 Solicitando permiso POST_NOTIFICATIONS...");
                ActivityCompat.requestPermissions(
                        this,
                        new String[] { Manifest.permission.POST_NOTIFICATIONS },
                        REQUEST_NOTIFICATION_PERMISSION);
                return;
            }
        }

        startLlamaServiceDelayed();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode,
            @NonNull String[] permissions,
            @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);

        if (requestCode == REQUEST_MICROPHONE_PERMISSION) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                Log.i(TAG, "✅ Permiso de micrófono concedido");
            } else {
                Log.w(TAG, "⚠️ Permiso de micrófono denegado");
            }
        }

        if (requestCode == REQUEST_NOTIFICATION_PERMISSION) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                Log.i(TAG, "✅ Permiso POST_NOTIFICATIONS concedido");
            } else {
                Log.w(TAG, "⚠️ Permiso POST_NOTIFICATIONS denegado");
            }
            startLlamaServiceDelayed();
        }
    }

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