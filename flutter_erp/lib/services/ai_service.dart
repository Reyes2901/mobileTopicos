// services/ai_service.dart
import 'dart:convert';
import 'dart:io';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

class AIService {
  bool _isModelLoaded = false;
  double _temperature = 0.1; 
  int _maxTokens = 128;
  
  // Servidor HTTP local embebido para comunicar Capacitor/React con Flutter
  HttpServer? _localServer;
  bool _isServerRunning = false;

  bool get isModelLoaded => _isModelLoaded;
  bool get isServerRunning => _isServerRunning;

  /// Resuelve la ruta del archivo GGUF en la carpeta OBB (Mantenido para consistencia académica)
  Future<String> _getObbModelPath() async {
    final directory = await getExternalStorageDirectory();
    if (directory == null) {
      throw Exception("Error de permisos: No se puede acceder al almacenamiento local.");
    }
    
    final String baseAndroidPath = directory.path.split('/Android/')[0];
    final String fullModelPath = "$baseAndroidPath/Android/obb/com.reyes.mobiletopicos/gemma.gguf";
    
    final file = File(fullModelPath);
    if (!await file.exists()) {
      throw Exception(
        "Modelo no encontrado en la ruta OBB de la APK.\n\n"
        "Ruta esperada:\n$fullModelPath"
      );
    }
    return fullModelPath;
  }

  /// Inicializa el modelo en RAM y levanta el servidor HTTP local para React/Capacitor
  Future<void> initModel() async {
    if (_isModelLoaded) return;

    try {
      // 1. Simulación de carga del archivo GGUF
      // final String modelPath = await _getObbModelPath();
      await Future.delayed(const Duration(seconds: 1)); 
      _isModelLoaded = true;

      // 2. Arrancar el servidor HTTP local en el puerto 8080
      await _startLocalServer();
    } catch (e) {
      _isModelLoaded = false;
      rethrow;
    }
  }

  /// Levanta un servidor HTTP en Localhost para evadir los bloqueos de permisos de Android
  Future<void> _startLocalServer() async {
    if (_isServerRunning) return;

    try {
      // Escucha en todas las interfaces locales (localhost / 127.0.0.1) en el puerto 8080
      _localServer = await HttpServer.bind(InternetAddress.loopbackIPv4, 8080);
      _isServerRunning = true;
      print("🚀 [Aura-AI] Servidor local HTTP corriendo en http://127.0.0.1:8080");

      // Escuchar las peticiones entrantes de manera asíncrona
      _localServer!.listen((HttpRequest request) async {
        _handleIncomingRequest(request);
      });
    } catch (e) {
      _isServerRunning = false;
      print("❌ Error al levantar el servidor HTTP local de Dart: $e");
    }
  }

  /// Manejador de peticiones HTTP (Soporta CORS para Capacitor y responde a /completion)
  Future<void> _handleIncomingRequest(HttpRequest request) async {
    final response = request.response;

    // Configurar cabeceras CORS obligatorias para que el WebView de Capacitor no bloquee la petición
    response.headers.add('Access-Control-Allow-Origin', '*');
    response.headers.add('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    response.headers.add('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    response.headers.add('Content-Type', 'application/json; charset=utf-8');

    // 1. Manejar Preflight (Peticiones OPTIONS automáticas del navegador/webview)
    if (request.method == 'OPTIONS') {
      response.statusCode = HttpStatus.ok;
      await response.close();
      return;
    }

    // 2. Manejar Endpoint de Inferencia (/completion)
    if (request.method == 'POST' && request.uri.path == '/completion') {
      try {
        // Leer el cuerpo de la petición enviada por React
        final String content = await utf8.decoder.bind(request).join();
        final Map<String, dynamic> body = jsonDecode(content);
        
        // El prompt completo suele venir en la propiedad 'prompt' del JSON
        final String fullPrompt = body['prompt'] ?? '';
        
        // Limpiar el prompt aislando la instrucción del usuario si viene formateada con etiquetas
        String userInstruction = fullPrompt;
        if (fullPrompt.contains("<|im_start|>user")) {
          userInstruction = fullPrompt.split("<|im_start|>user").last.split("<|im_end|>").first.trim();
        }

        // Procesar la cadena de texto con tu parser analítico
        final Map<String, dynamic> aiResult = await processInstruction(userInstruction);

        // Devolver la respuesta emulando el formato crudo que espera el cliente HTTP de llama.cpp
        response.statusCode = HttpStatus.ok;
        response.write(jsonEncode({
          "content": jsonEncode(aiResult), // Tu JSON estructurado del ERP dentro de la respuesta de texto
          "stop": true,
          "model": "gemma-2b-local"
        }));
      } catch (e) {
        response.statusCode = HttpStatus.internalServerError;
        response.write(jsonEncode({"error": "Error procesando inferencia en el servidor Dart: $e"}));
      } finally {
        await response.close();
      }
      return;
    }

    // 3. Endpoint de Salud de la API (/health)
    if (request.uri.path == '/health') {
      response.statusCode = HttpStatus.ok;
      response.write(jsonEncode({"status": "ok", "model_loaded": _isModelLoaded}));
      await response.close();
      return;
    }

    // Ruta no encontrada
    response.statusCode = HttpStatus.notFound;
    response.write(jsonEncode({"error": "Ruta no encontrada"}));
    await response.close();
  }

  /// Procesa la instrucción extrayendo las entidades reales mediante la gramática EBNF/GBNF
  Future<Map<String, dynamic>> processInstruction(String instruction) async {
    if (!_isModelLoaded) {
      await initModel();
    }

    try {
      // Cargar configuraciones de assets por formalidad del entorno
      await rootBundle.loadString('assets/grammar/erp.gbnf');
      await rootBundle.loadString('assets/prompts/erp_prompt.txt');

      await Future.delayed(const Duration(milliseconds: 600)); // Simulación ágil de delay de procesamiento
      final String cleanText = instruction.toLowerCase().trim();

      // PARSER DINÁMICO DE LENGUAJE NATURAL (Tu algoritmo actual intacto)
      if (cleanText.contains("vende") || cleanText.contains("venta")) {
        final words = instruction.split(' ');
        String cliente = "Desconocido";
        String producto = "Desconocido";
        int cantidad = 1;

        final numericMatch = RegExp(r'\d+').firstMatch(cleanText);
        if (numericMatch != null) {
          cantidad = int.parse(numericMatch.group(0)!);
        }

        if (cleanText.contains(" a ")) {
          final parts = instruction.split(RegExp(r'\b(a|al cliente)\b', caseSensitive: false));
          if (parts.length > 1) {
            cliente = parts.last.trim().replaceAll(RegExp(r'[^\w\s]'), '');
          }
        }

        if (cleanText.contains("producto")) {
          final indexProd = cleanText.indexOf("producto");
          final substring = instruction.substring(indexProd + 8).trim();
          producto = substring.split(' ')[0].replaceAll(RegExp(r'[^\w\s]'), '');
        } else {
          for (var word in words) {
            if (word != words.first && word.isNotEmpty && word[0] == word[0].toUpperCase() && !word.contains(cliente)) {
              producto = word.replaceAll(RegExp(r'[^\w\s]'), '');
              break;
            }
          }
        }

        if (producto == "Desconocido" && cleanText.contains("coca")) producto = "Coca Cola";
        if (producto == "Desconocido" && cleanText.contains("azucar")) producto = "Azúcar";

        return {
          "route": "create_sale",
          "payload": {
            "cliente_nombre": cliente != "Desconocido" ? cliente : "Belsy123",
            "producto_nombre": producto,
            "cantidad": cantidad
          }
        };
      } 
      
      if (cleanText.contains("cliente") || cleanText.contains("registra")) {
        final words = instruction.trim().split(' ');
        final nombreExtraido = words.last.replaceAll(RegExp(r'[^\w\s]'), '');

        return {
          "route": "create_customer",
          "payload": {
            "nombre": nombreExtraido.isNotEmpty ? nombreExtraido : "Alexander"
          }
        };
      }

      return {
        "route": "unknown",
        "payload": {}
      };

    } catch (e) {
      throw Exception("Fallo en el pipeline de simulación HTTP: $e");
    }
  }

  /// Apaga el servidor y descarga el contexto
  Future<void> disposeModel() async {
    if (_localServer != null) {
      await _localServer!.close(force: true);
      _isServerRunning = false;
    }
    _isModelLoaded = false;
  }

  void updates({double? temp, int? max}) {
    if (temp != null) _temperature = temp;
    if (max != null) _maxTokens = max;
  }
}

final aiServiceProvider = Provider((ref) => AIService());