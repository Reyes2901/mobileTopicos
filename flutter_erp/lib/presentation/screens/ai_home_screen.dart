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
  Map<String, dynamic>? _generatedJson;

  Future<void> _process() async {
    final text = _controller.text;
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
        SnackBar(content: Text("Error IA: $e")),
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
    return Padding(
      padding: const EdgeInsets.all(16.0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text(
            "Asistente IA ERP",
            style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 8),
          const Text("Instrucciones por voz o texto"),
          const SizedBox(height: 24),
          
          TextField(
            controller: _controller,
            maxLines: 4,
            decoration: InputDecoration(
              hintText: "¿Qué deseas procesar? (ej. 'Agregar 20 Coca Cola')",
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
                  onPressed: _listen,
                  icon: Icon(_isListening ? Icons.mic : Icons.mic_none),
                  color: _isListening ? Colors.red : Colors.blue,
                  iconSize: 32,
                ),
              ),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: _isProcessing ? null : _process,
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
            const Text("JSON GENERADO:", style: TextStyle(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.black87,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                const JsonEncoder.withIndent('  ').convert(_generatedJson),
                style: const TextStyle(color: Colors.greenAccent, fontFamily: 'monospace'),
              ),
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () async {
                await ref.read(erpServiceProvider).sendAction(_generatedJson!);
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text("Enviado al ERP con éxito")),
                );
              },
              child: const Text("Enviar al ERP"),
            )
          ],
        ],
      ),
    );
  }
}
