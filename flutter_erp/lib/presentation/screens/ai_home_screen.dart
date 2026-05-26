// screens/ai_home_screen.dart
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../services/ai_service.dart';
import '../../services/erp_service.dart';
import 'package:speech_to_text/speech_to_text.dart' as stt;

class AIHomeScreen extends ConsumerStatefulWidget {
  const AIHomeScreen({super.key});

  @override
  ConsumerState<AIHomeScreen> createState() => _AIHomeScreenState();
}

class _AIHomeScreenState extends ConsumerState<AIHomeScreen> {
  final TextEditingController _controller = TextEditingController();
  final stt.SpeechToText _speech = stt.SpeechToText();
  
  bool _isListening = false;
  bool _isProcessing = false;
  bool _isSendingToERP = false; 
  Map<String, dynamic>? _generatedJson;

  late VoskFlutterPlugin _vosk;
  Model? _model; 
  Recognizer? _recognizer;
  //Para persistencia de datos
  static Map<String, dynamic>? _persistentJson;

  // Inicializar modelo local automáticamente desde OBB al entrar a la vista
  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      final aiService = ref.read(aiServiceProvider);
      if (!aiService.isModelLoaded) {
        await aiService.initModel();
      }
    });
  }
  Future<void> _initVosk() async {
    _vosk = voskFlutterPlugin.instance();
    //debes tener el modelo en assets/models/vosk-model-small-es-0.42.zip
    final modelPath = await _vosk.getAssetPath("assets/models/vosk-model-small-es-0.42.zip");
    _model = await _vosk.createModel(modelP)
    _recognizer = await _vosk.createRecognizer(model!, 16000, 1024, "es-ES");  
  }
  Future<void> _listen() async {
    if(!_isListening){
      setState(()=> _isListening = true);
      //iniciar escucha real con Vosk
      _vosk.startDefaultIntent(_recognizer!, (result){
        setState(() {
          _controller.text = result['text'];
        });
      });
    }else{
      await _vosk.stopDefaultIntent();
      setState(()=> _isListening = false);
    }  
  }const copyToClipboard = async (text: string) => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      alert("JSON copiado al portapapeles");
    } else {
      // Fallback para entornos donde navigator.clipboard falle
      const textArea = document.createElement("textarea");
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      alert("JSON copiado (fallback)");
    }
  } catch (err) {
    console.error("Fallo al copiar:", err);
  }
};
  /// PASO 1: Inferencia local mediante la gramática GBNF (Generación de JSON)
  Future<void> _process() async {
    final text = _controller.text.trim();
    if (text.isEmpty) return;
    setState(() {
      _isProcessing = true;
      _generatedJson = null;
    });

    try {
      final result = await ref.read(aiServiceProvider).processInstruction(text);
      setState(() {
        _generatedJson = result;
        _isProcessing = false;
      });
    } catch (e) {
      setState(() => _isProcessing = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text("Error de Inferencia IA: $e")),
      ); 
    }
    _persistentJson=result; //Guardado persistente
    setState(()=>_generatedJson = result);
  }

  /// PASO 2: Confirmación manual del usuario. Resuelve nombres a IDs e impacta el ERP.
  Future<void> _enviarAccionAlERP() async {
    if (_generatedJson == null || _generatedJson!['route'] == 'unknown') return;

    setState(() => _isSendingToERP = true);

    try {
      // Invocamos el orquestador del erp_service que mapea e indexa los IDs
      final response = await ref.read(erpServiceProvider).processAIAction(_generatedJson!);
      
      setState(() {
        _isSendingToERP = false;
        _generatedJson = null; // Limpiamos el JSON tras el éxito
      });
      
      _controller.clear(); // Limpiamos la caja de texto original

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text("Éxito: Operación consolidada en ERP. ID de Registro: ${response.data['data']['id']}"),
          backgroundColor: Colors.green,
        ),
      );
    } catch (e) {
      setState(() => _isSendingToERP = false);
      
      // Capturamos los errores controlados devueltos por FastAPI (Ej: Stock Insuficiente o Falta Cliente)
      showDialog(
        context: context,
        builder: (context) => AlertDialog(
          title: const Row(
            children: [
              Icon(Icons.warning_amber_rounded, color: Colors.orange),
              SizedBox(width: 8),
              Text("Validación de Negocio"),
            ],
          ),
          content: Text(e.toString().replaceAll("Exception: ", "")),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text("Entendido"),
            )
          ],
        ),
      );
    }
  }

  Future<void> _listen() async {
    if (!_isListening) {
      bool available = await _speech.initialize();
      if (available) {
        setState(() => _isListening = true);
        _speech.listen(onResult: (result) {
          setState(() {
            _controller.text = result.recognizedWords;
          });
        });
      }
    } else {
      setState(() => _isListening = false);
      _speech.stop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView( 
      padding: const EdgeInsets.all(16.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            "Asistente IA ERP Local",
            style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 8),
          const Text("Instrucciones directas por voz o texto", style: TextStyle(color: Colors.grey)),
          const SizedBox(height: 24),
          
          TextField(
            controller: _controller,
            maxLines: 4,
            enabled: !_isProcessing && !_isSendingToERP,
            decoration: InputDecoration(
              hintText: "¿Qué deseas procesar? (ej. 'Vende 5 unidades de Coca Cola a Belsy123')",
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
              filled: true,
              fillColor: Colors.white,
            ),
          ),
          
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: IconButton(
                  onPressed: _isProcessing || _isSendingToERP ? null : _listen,
                  icon: Icon(_isListening ? Icons.mic : Icons.mic_none),
                  color: _isListening ? Colors.red : Colors.blue,
                  iconSize: 32,
                ),
              ),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: _isProcessing || _isSendingToERP ? null : _process,
                  icon: const Icon(Icons.auto_awesome),
                  label: const Text("Procesar"),
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                  ),
                ),
              ),
            ],
          ),
          
          const SizedBox(height: 24),
          if (_isProcessing) 
            const Center(child: CircularProgressIndicator()),
            
          if (_generatedJson != null) ...[
            const Text("ENTIDADES EXTRAÍDAS (IA LOCAL OBB):", style: TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.black87,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                children: [
                  Align(
                    alignment: alignment.topRight,
                    child: IconButton(
                      icon: const Icon(Icons.copy, color: Colors.white),
                      onPressed: _copyJsonToClipboard,
                    )
              ),
              Text(
                const JsonEncoder.withIndent('  ').convert(_generatedJson),
                style: const TextStyle(color: Colors.greenAccent, fontFamily: 'monospace'),
              ),
            ),
            const SizedBox(height: 16),
            ElevatedButton.icon(
              onPressed: _isSendingToERP || _generatedJson!['route'] == 'unknown' ? null : _enviarAccionAlERP,
              icon: _isSendingToERP 
                  ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.cloud_upload),
              label: Text(_isSendingToERP ? "Sincronizando..." : "Confirmar y Guardar en ERP"),
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.blueAccent,
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
            )
          ],
        ],
      ),
    );
  }
}