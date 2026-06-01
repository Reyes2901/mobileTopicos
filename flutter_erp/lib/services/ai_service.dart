// services/ai_service.dart
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';
import 'erp_service.dart';

class AIService {
  bool _isModelLoaded = false;
  bool _isServerRunning = false;
  late final ERPService _erpService;
  
  // Proceso de llama.cpp
  Process? _llamaProcess;
  
  // Servidor HTTP local para Capacitor/React
  HttpServer? _localServer;
  
  AIService(this._erpService);
  
  // ──────────────────────────────────────────────────────────────
  // GETTERS
  // ──────────────────────────────────────────────────────────────
  
  bool get isModelLoaded => _isModelLoaded;
  bool get isServerRunning => _isServerRunning;
  
  // ──────────────────────────────────────────────────────────────
  // INICIALIZACIÓN DEL MODELO
  // ──────────────────────────────────────────────────────────────
  
  /// Inicializa el modelo cargando el .gguf y el grammar
  Future<void> initModel() async {
    if (_isModelLoaded) return;
    
    try {
      print("🚀 Iniciando modelo IA...");
      
      final modelPath = await _getModelPath();
      final grammarPath = await _getGrammarPath();
      
      // Verificar que los archivos existen
      if (!await File(modelPath).exists()) {
        throw Exception("Modelo no encontrado en: $modelPath");
      }
      if (!await File(grammarPath).exists()) {
        throw Exception("Grammar no encontrado en: $grammarPath");
      }
      
      print("📁 Modelo: $modelPath");
      print("📁 Grammar: $grammarPath");
      
      // Iniciar llama.cpp server
      await _startLlamaServer(modelPath, grammarPath);
      
      // Iniciar servidor HTTP local para Capacitor
      await _startLocalServer();
      
      _isModelLoaded = true;
      print("✅ Modelo IA cargado correctamente");
      
    } catch (e) {
      print("❌ Error cargando modelo: $e");
      _isModelLoaded = false;
      rethrow;
    }
  }
  
  /// Inicia el servidor de llama.cpp
  Future<void> _startLlamaServer(String modelPath, String grammarPath) async {
    try {
      // Verificar si llama-server está disponible
      final whichResult = await Process.run('which', ['llama-server']);
      if (whichResult.exitCode != 0) {
        print("⚠️ llama-server no encontrado en PATH, usando servidor simulado");
        return;
      }
      
      _llamaProcess = await Process.start(
        'llama-server',
        [
          '-m', modelPath,
          '--grammar-file', grammarPath,
          '--grammar', 'root',
          '--host', '127.0.0.1',
          '--port', '8081',
          '-c', '2048',
          '-ngl', '99',
          '--temp', '0.1',
          '--top-p', '0.9',
          '--repeat-penalty', '1.1',
          '-b', '512',
          '--threads', '4',
        ],
        runInShell: true,
      );
      
      // Monitorear stdout para confirmar inicio
      _llamaProcess!.stdout.listen((data) {
        final output = utf8.decode(data);
        print("[llama] $output");
        if (output.contains("HTTP server listening")) {
          print("✅ llama-server listo en http://127.0.0.1:8081");
        }
      });
      
      _llamaProcess!.stderr.listen((data) {
        print("[llama err] ${utf8.decode(data)}");
      });
      
      // Esperar a que el servidor esté listo
      await Future.delayed(const Duration(seconds: 3));
      
    } catch (e) {
      print("⚠️ No se pudo iniciar llama-server: $e");
      print("Usando modo simulado para desarrollo");
    }
  }
  
  /// Inicia servidor HTTP local para recibir peticiones de Capacitor/React
  Future<void> _startLocalServer() async {
    if (_isServerRunning) return;
    
    try {
      _localServer = await HttpServer.bind(InternetAddress.loopbackIPv4, 8080);
      _isServerRunning = true;
      print("🚀 Servidor HTTP local corriendo en http://127.0.0.1:8080");
      
      _localServer!.listen(_handleHttpRequest);
    } catch (e) {
      print("❌ Error iniciando servidor HTTP: $e");
      _isServerRunning = false;
    }
  }
  
  // ──────────────────────────────────────────────────────────────
  // MANEJADOR DE PETICIONES HTTP
  // ──────────────────────────────────────────────────────────────
  
  Future<void> _handleHttpRequest(HttpRequest request) async {
    final response = request.response;
    
    // Configurar CORS
    response.headers.add('Access-Control-Allow-Origin', '*');
    response.headers.add('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    response.headers.add('Access-Control-Allow-Headers', 'Content-Type');
    response.headers.add('Content-Type', 'application/json');
    
    // Manejar preflight
    if (request.method == 'OPTIONS') {
      response.statusCode = HttpStatus.ok;
      await response.close();
      return;
    }
    
    // Endpoint de inferencia
    if (request.method == 'POST' && request.uri.path == '/completion') {
      try {
        final content = await utf8.decoder.bind(request).join();
        final body = jsonDecode(content);
        final userMessage = body['prompt'] ?? '';
        
        final result = await processUserMessage(userMessage);
        
        response.statusCode = HttpStatus.ok;
        response.write(jsonEncode({
          'content': jsonEncode(result),
          'stop': true,
          'model': 'gemma-2b-local'
        }));
      } catch (e) {
        response.statusCode = HttpStatus.internalServerError;
        response.write(jsonEncode({'error': 'Error: $e'}));
      }
      await response.close();
      return;
    }
    
    // Endpoint de salud
    if (request.uri.path == '/health') {
      response.statusCode = HttpStatus.ok;
      response.write(jsonEncode({
        'status': 'ok',
        'model_loaded': _isModelLoaded,
        'server_running': _isServerRunning
      }));
      await response.close();
      return;
    }
    
    // Ruta no encontrada
    response.statusCode = HttpStatus.notFound;
    response.write(jsonEncode({'error': 'Not found'}));
    await response.close();
  }
  
  // ──────────────────────────────────────────────────────────────
  // PROCESAMIENTO DE MENSAJES
  // ──────────────────────────────────────────────────────────────
  
  /// Procesa el mensaje del usuario usando el modelo REAL
  Future<Map<String, dynamic>> processUserMessage(String userMessage) async {
    if (!_isModelLoaded) {
      await initModel();
    }
    
    // Construir el prompt con contexto del ERP
    final prompt = await _buildPromptWithContext(userMessage);
    
    // Enviar a llama.cpp o usar simulador
    final response = await _queryModel(prompt);
    
    // Parsear JSON de respuesta
    try {
      // Limpiar la respuesta (remover markdown, espacios, etc.)
      String cleanResponse = response.trim();
      if (cleanResponse.startsWith('```json')) {
        cleanResponse = cleanResponse.substring(7);
      }
      if (cleanResponse.startsWith('```')) {
        cleanResponse = cleanResponse.substring(3);
      }
      if (cleanResponse.endsWith('```')) {
        cleanResponse = cleanResponse.substring(0, cleanResponse.length - 3);
      }
      cleanResponse = cleanResponse.trim();
      
      final jsonResponse = jsonDecode(cleanResponse);
      return jsonResponse;
    } catch (e) {
      print("Error parseando JSON: $e");
      print("Respuesta original: $response");
      
      // Intentar extraer JSON de la respuesta
      final extracted = _extractJsonFromText(response);
      if (extracted != null) {
        return extracted;
      }
      
      return {
        "route": "error",
        "message": "No pude interpretar tu solicitud. ¿Puedes reformularla?",
        "raw_response": response.substring(0, response.length > 100 ? 100 : response.length)
      };
    }
  }
  
  /// Extrae JSON de texto plano
  Map<String, dynamic>? _extractJsonFromText(String text) {
    final regex = RegExp(r'\{[^{}]*\}');
    final match = regex.firstMatch(text);
    if (match != null) {
      try {
        return jsonDecode(match.group(0)!);
      } catch (_) {}
    }
    return null;
  }
  
  /// Construye el prompt con contexto dinámico del ERP
  Future<String> _buildPromptWithContext(String userMessage) async {
    // Obtener contexto actual del ERP
    final productos = await _erpService.getInventory();
    final clientes = await _erpService.getCustomers();
    
    final nombresProductos = productos.map((p) => p['nombre']).join(', ');
    final nombresClientes = clientes.map((c) => c['nombre']).join(', ');
    
    // Cargar prompt base desde assets
    String basePrompt = '';
    try {
      basePrompt = await rootBundle.loadString('assets/prompts/erp_prompt.txt');
    } catch (e) {
      basePrompt = _getDefaultPrompt();
    }
    
    return '''
$basePrompt

CONTEXTO ACTUAL DEL ERP:
- Productos existentes: ${nombresProductos.isNotEmpty ? nombresProductos : 'No hay productos aún'}
- Clientes existentes: ${nombresClientes.isNotEmpty ? nombresClientes : 'No hay clientes aún'}

INSTRUCCIÓN DEL USUARIO: "$userMessage"

RESPUESTA JSON:
''';
  }
  
  String _getDefaultPrompt() {
    return '''
Eres un asistente ERP. Conviertes lenguaje natural a JSON.

REGLAS:
- "vende X producto a cliente" → create_sale
- "crea/agrega producto" → add_product  
- "registra cliente" → create_customer
- "añade stock" → add_stock

Formato JSON:
{"route": "create_sale", "payload": {"customer_name": "X", "product_name": "Y", "quantity": N}}
{"route": "add_product", "payload": {"name": "X", "price": N, "stock": N, "category": "Z"}}
{"route": "create_customer", "payload": {"name": "X"}}
{"route": "add_stock", "payload": {"name": "X", "quantity": N}}
''';
  }
  
  // ──────────────────────────────────────────────────────────────
  // CONSULTA AL MODELO
  // ──────────────────────────────────────────────────────────────
  
  /// Consulta el modelo llama.cpp vía HTTP o usa simulador
  Future<String> _queryModel(String prompt) async {
    // Intentar con llama-server real
    try {
      final dio = Dio(BaseOptions(
        connectTimeout: const Duration(seconds: 30),
        receiveTimeout: const Duration(seconds: 60),
      ));
      
      final response = await dio.post(
        'http://127.0.0.1:8081/completion',
        data: {
          'prompt': prompt,
          'n_predict': 256,
          'temperature': 0.1,
          'top_p': 0.9,
          'top_k': 40,
          'repeat_penalty': 1.1,
          'stop': ['\n\n', '</s>', 'User:', 'Usuario:'],
          'stream': false,
        },
      );
      
      if (response.data != null && response.data['content'] != null) {
        return response.data['content'];
      }
    } catch (e) {
      print("⚠️ llama-server no disponible: $e");
    }
    
    // Fallback a simulador inteligente
    print("🔄 Usando modo simulado");
    return _simulateModelResponse(prompt);
  }
  
  /// Simulador inteligente de respuestas del modelo
  String _simulateModelResponse(String prompt) {
    final userMessage = _extractUserMessage(prompt);
    final cleanText = userMessage.toLowerCase().trim();
    
    // Detectar VENTAS
    if (cleanText.contains('vende') || 
        cleanText.contains('vender') ||
        cleanText.contains('venta') ||
        (cleanText.contains('comprar') && cleanText.contains('a'))) {
      
      // Patrón: vende/compra X producto a cliente
      final quantityMatch = RegExp(r'(\d+)').firstMatch(cleanText);
      final quantity = quantityMatch != null ? int.parse(quantityMatch.group(1)!) : 1;
      
      // Extraer producto y cliente
      String productName = 'producto';
      String customerName = 'cliente';
      
      // Buscar "a cliente"
      final aIndex = cleanText.indexOf(' a ');
      if (aIndex != -1) {
        customerName = cleanText.substring(aIndex + 3).trim();
        final beforeA = cleanText.substring(0, aIndex);
        final words = beforeA.split(' ');
        for (var word in words) {
          if (RegExp(r'^\d+$').hasMatch(word)) continue;
          if (word == 'vende' || word == 'vender' || word == 'compra' || word == 'comprar') continue;
          productName = word;
          break;
        }
      } else {
        final words = cleanText.split(' ');
        for (var word in words) {
          if (RegExp(r'^\d+$').hasMatch(word)) continue;
          if (word == 'vende' || word == 'vender') continue;
          productName = word;
          break;
        }
      }
      
      return jsonEncode({
        "route": "create_sale",
        "payload": {
          "customer_name": customerName,
          "product_name": productName,
          "quantity": quantity
        }
      });
    }
    
    // Detectar CREAR PRODUCTO
    if (cleanText.contains('crear') || 
        cleanText.contains('nuevo') || 
        cleanText.contains('agregar') ||
        cleanText.contains('añadir')) {
      
      String productName = 'producto';
      double price = 10.0;
      int stock = 0;
      
      // Extraer nombre
      final nameMatch = RegExp(r'(?:crear|nuevo|agregar|añadir)\s+(?:producto\s+)?([a-zA-Záéíóúñ\s]+?)(?:\s+con|\s+precio|$)').firstMatch(cleanText);
      if (nameMatch != null) {
        productName = nameMatch.group(1)!.trim();
      }
      
      // Extraer precio
      final priceMatch = RegExp(r'precio\s*[:=]?\s*\$?(\d+(?:\.\d+)?)').firstMatch(cleanText);
      if (priceMatch != null) {
        price = double.parse(priceMatch.group(1)!);
      }
      
      // Extraer cantidad/stock
      final stockMatch = RegExp(r'(\d+)\s*(?:unidades?|stock)').firstMatch(cleanText);
      if (stockMatch != null) {
        stock = int.parse(stockMatch.group(1)!);
      }
      
      return jsonEncode({
        "route": "add_product",
        "payload": {
          "name": productName,
          "price": price,
          "stock": stock,
          "category": "General"
        }
      });
    }
    
    // Detectar CLIENTE
    if (cleanText.contains('cliente') && 
        (cleanText.contains('crear') || cleanText.contains('registrar') || cleanText.contains('nuevo'))) {
      
      String customerName = 'cliente';
      final nameMatch = RegExp(r'(?:cliente|usuario)\s+(?:llamado|nombrado)?\s+([a-zA-Záéíóúñ\s]+)$').firstMatch(cleanText);
      if (nameMatch != null) {
        customerName = nameMatch.group(1)!.trim();
      }
      
      return jsonEncode({
        "route": "create_customer",
        "payload": {"name": customerName}
      });
    }
    
    // Detectar AÑADIR STOCK
    if ((cleanText.contains('stock') || cleanText.contains('existencia')) &&
        (cleanText.contains('añadir') || cleanText.contains('agregar') || cleanText.contains('más'))) {
      
      String productName = 'producto';
      int quantity = 10;
      
      final productMatch = RegExp(r'(?:stock|existencia)(?:\s+de)?\s+([a-zA-Záéíóúñ\s]+?)(?:\s+\d+|\s*$)').firstMatch(cleanText);
      if (productMatch != null) {
        productName = productMatch.group(1)!.trim();
      }
      
      final quantityMatch = RegExp(r'(\d+)').firstMatch(cleanText);
      if (quantityMatch != null) {
        quantity = int.parse(quantityMatch.group(1)!);
      }
      
      return jsonEncode({
        "route": "add_stock",
        "payload": {
          "name": productName,
          "quantity": quantity
        }
      });
    }
    
    // Respuesta por defecto
    return jsonEncode({
      "route": "error",
      "message": "No entendí tu solicitud. Por favor, intenta con: 'vende 3 cocas a juan', 'crea producto azúcar', o 'registra cliente maria'"
    });
  }
  
  String _extractUserMessage(String fullPrompt) {
    final regex = RegExp(r'INSTRUCCIÓN DEL USUARIO: "([^"]+)"');
    final match = regex.firstMatch(fullPrompt);
    if (match != null) {
      return match.group(1)!;
    }
    return fullPrompt;
  }
  
  // ──────────────────────────────────────────────────────────────
  // MÉTODOS AUXILIARES - RUTAS DE ARCHIVOS
  // ──────────────────────────────────────────────────────────────
  
  Future<String> _getModelPath() async {
    try {
      // Primero intentar en OBB (APK expansion)
      final directory = await getExternalStorageDirectory();
      if (directory != null) {
        final String baseAndroidPath = directory.path.split('/Android/')[0];
        final String obbPath = "$baseAndroidPath/Android/obb/com.reyes.mobiletopicos/gemma.gguf";
        if (await File(obbPath).exists()) {
          return obbPath;
        }
      }
    } catch (e) {
      print("Error buscando en OBB: $e");
    }
    
    // Fallback a assets locales
    final documentDir = await getApplicationDocumentsDirectory();
    final localPath = '${documentDir.path}/models/gemma.gguf';
    
    // Si no existe, copiar desde assets
    if (!await File(localPath).exists()) {
      try {
        final byteData = await rootBundle.load('assets/models/gemma.gguf');
        final file = File(localPath);
        await file.create(recursive: true);
        await file.writeAsBytes(byteData.buffer.asUint8List());
        print("✅ Modelo copiado a: $localPath");
      } catch (e) {
        print("⚠️ Modelo no encontrado en assets, usando modo simulado");
        return localPath; // Retorna aunque no exista, se usará modo simulado
      }
    }
    
    return localPath;
  }
  
  Future<String> _getGrammarPath() async {
    final documentDir = await getApplicationDocumentsDirectory();
    final localPath = '${documentDir.path}/grammar/erp.gbnf';
    
    if (!await File(localPath).exists()) {
      try {
        final byteData = await rootBundle.load('assets/grammar/erp.gbnf');
        final file = File(localPath);
        await file.create(recursive: true);
        await file.writeAsBytes(byteData.buffer.asUint8List());
        print("✅ Grammar copiado a: $localPath");
      } catch (e) {
        print("⚠️ Grammar no encontrado en assets");
        return localPath;
      }
    }
    
    return localPath;
  }
  
  // ──────────────────────────────────────────────────────────────
  // LIMPIEZA Y CIERRE
  // ──────────────────────────────────────────────────────────────
  
  Future<void> disposeModel() async {
    if (_llamaProcess != null) {
      _llamaProcess!.kill();
      await _llamaProcess!.exitCode;
      _llamaProcess = null;
    }
    
    if (_localServer != null) {
      await _localServer!.close(force: true);
      _localServer = null;
    }
    
    _isModelLoaded = false;
    _isServerRunning = false;
    print("🛑 Modelo IA descargado");
  }
  
  void updateConfig({double? temperature, int? maxTokens}) {
    // En un futuro, para ajustar parámetros del modelo
  }
}

// ──────────────────────────────────────────────────────────────
// PROVIDER RIVERPOD
// ──────────────────────────────────────────────────────────────

final aiServiceProvider = Provider((ref) {
  final erpService = ref.watch(erpServiceProvider);
  return AIService(erpService);
});