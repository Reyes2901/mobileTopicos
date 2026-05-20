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
import org.json.JSONObject;
import java.io.*;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LlamaService extends Service {
    private static final String TAG = "LlamaService";
    private static final int PORT = 9999;
    private static final String CHANNEL_ID = "llama_service_channel";
    private static final int NOTIFICATION_ID = 1001;

    private ServerSocket serverSocket;
    private ExecutorService threadPool;
    private volatile boolean isRunning = true;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        // Notificación foreground
        Intent notificationIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this, 0, notificationIntent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Aura AI - QWEN 2.5")
                .setContentText("Modelo QWEN 2.5 1.5B listo en puerto " + PORT)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();

        startForeground(NOTIFICATION_ID, notification);

        // Iniciar servidor HTTP en thread separado
        threadPool = Executors.newFixedThreadPool(4);
        threadPool.execute(this::startServer);
    }

    private void startServer() {
        try {
            serverSocket = new ServerSocket(PORT);
            Log.i(TAG, "✅ Servidor iniciado en http://127.0.0.1:" + PORT);

            while (isRunning) {
                Socket client = serverSocket.accept();
                threadPool.execute(() -> handleClient(client));
            }
        } catch (IOException e) {
            if (isRunning) {
                Log.e(TAG, "Error en servidor", e);
            }
        }
    }

    private void handleClient(Socket client) {
        try (
                BufferedReader reader = new BufferedReader(
                        new InputStreamReader(client.getInputStream()));
                PrintWriter writer = new PrintWriter(
                        new OutputStreamWriter(client.getOutputStream(), StandardCharsets.UTF_8), true)) {
            // Leer primera línea (request line)
            String requestLine = reader.readLine();
            if (requestLine == null)
                return;

            String[] parts = requestLine.split(" ");
            String method = parts[0];
            String path = parts[1];

            Log.d(TAG, "Request: " + method + " " + path);

            // Leer headers
            String header;
            int contentLength = 0;
            while ((header = reader.readLine()) != null && !header.isEmpty()) {
                if (header.toLowerCase().startsWith("content-length:")) {
                    contentLength = Integer.parseInt(header.substring(15).trim());
                }
            }

            // ── Rutas ──────────────────────────────────────────────────
            if (path.equals("/health")) {
                sendResponse(writer, 200, "OK");

            } else if (path.equals("/completion") && method.equals("POST")) {
                handleCompletion(reader, writer, contentLength);

            } else if (path.equals("/completion") && method.equals("OPTIONS")) {
                sendResponse(writer, 200, "");

            } else {
                sendResponse(writer, 404, "Not Found");
            }

        } catch (Exception e) {
            Log.e(TAG, "Error manejando cliente", e);
        } finally {
            try {
                client.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void handleCompletion(BufferedReader reader, PrintWriter writer, int contentLength) {
        try {
            // Leer body
            char[] body = new char[contentLength];
            int read = reader.read(body, 0, contentLength);
            String bodyStr = new String(body, 0, read);

            JSONObject input = new JSONObject(bodyStr);
            String prompt = input.getString("prompt");
            String grammar = input.optString("grammar", null);

            Log.i(TAG, "🧠 Inferencia: " + prompt.substring(0, Math.min(50, prompt.length())) + "...");

            // ── EJECUTAR QWEN 2.5 ────────────────────────────────────
            String modeloPath = getFilesDir().getAbsolutePath() + "/qwen2.5-1.5b-instruct-q4_k_m.gguf"; // Obtener
                                                                                                        // directorio de
                                                                                                        // librerías
                                                                                                        // nativas
                                                                                                        // (CORREGIDO)
            String nativeLibPath = getApplicationInfo().nativeLibraryDir;

            // Construir comando
            ProcessBuilder pb = new ProcessBuilder();

            if (grammar != null && !grammar.isEmpty()) {
                // Guardar grammar temporal
                File grammarFile = new File(getCacheDir(), "temp_grammar.gbnf");
                try (FileWriter fw = new FileWriter(grammarFile)) {
                    fw.write(grammar);
                }

                pb.command(
                        nativeLibPath + "/libllama.so",
                        "-m", modeloPath,
                        "-p", prompt,
                        "--temp", "0.1",
                        "--top-p", "0.9",
                        "-n", "256",
                        "--grammar-file", grammarFile.getAbsolutePath(),
                        "--no-display-prompt");
            } else {
                pb.command(
                        nativeLibPath + "/libllama.so",
                        "-m", modeloPath,
                        "-p", prompt,
                        "--temp", "0.1",
                        "--top-p", "0.9",
                        "-n", "256",
                        "--no-display-prompt");
            }

            pb.directory(getCacheDir());
            pb.redirectErrorStream(true);

            Process process = pb.start();

            // Leer salida
            BufferedReader procReader = new BufferedReader(
                    new InputStreamReader(process.getInputStream()));
            StringBuilder output = new StringBuilder();
            String line;
            long start = System.currentTimeMillis();

            while ((line = procReader.readLine()) != null) {
                output.append(line).append("\n");
                if (System.currentTimeMillis() - start > 30000) {
                    process.destroyForcibly();
                    break;
                }
            }

            process.waitFor();

            // Limpiar output
            String cleanOutput = output.toString();
            if (cleanOutput.startsWith(prompt)) {
                cleanOutput = cleanOutput.substring(prompt.length()).trim();
            }

            Log.i(TAG, "✅ Inferencia completada (" + (System.currentTimeMillis() - start) + "ms)");

            // Responder JSON
            JSONObject response = new JSONObject();
            response.put("content", cleanOutput);
            response.put("stop_reason", "end");

            sendJsonResponse(writer, 200, response.toString());

        } catch (Exception e) {
            Log.e(TAG, "Error en inferencia", e);
            try {
                JSONObject error = new JSONObject();
                error.put("content", "");
                error.put("error", e.getMessage());
                sendJsonResponse(writer, 500, error.toString());
            } catch (Exception ex) {
                sendResponse(writer, 500, "Internal Server Error");
            }
        }
    }

    private void sendResponse(PrintWriter writer, int statusCode, String body) {
        writer.print("HTTP/1.1 " + statusCode + " OK\r\n");
        writer.print("Access-Control-Allow-Origin: *\r\n");
        writer.print("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        writer.print("Access-Control-Allow-Headers: Content-Type\r\n");
        writer.print("Content-Type: text/plain\r\n");
        writer.print("Content-Length: " + body.getBytes(StandardCharsets.UTF_8).length + "\r\n");
        writer.print("Connection: close\r\n");
        writer.print("\r\n");
        writer.print(body);
        writer.flush();
    }

    private void sendJsonResponse(PrintWriter writer, int statusCode, String json) {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        writer.print("HTTP/1.1 " + statusCode + " OK\r\n");
        writer.print("Access-Control-Allow-Origin: *\r\n");
        writer.print("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
        writer.print("Access-Control-Allow-Headers: Content-Type\r\n");
        writer.print("Content-Type: application/json\r\n");
        writer.print("Content-Length: " + bytes.length + "\r\n");
        writer.print("Connection: close\r\n");
        writer.print("\r\n");
        writer.print(json);
        writer.flush();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Aura AI Service",
                    NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Servicio de inferencia QWEN 2.5");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
        }
        if (threadPool != null) {
            threadPool.shutdown();
        }
        super.onDestroy();
        Log.i(TAG, "Servidor detenido");
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}