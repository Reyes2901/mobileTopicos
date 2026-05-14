import 'dart:convert';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class AIService {
  bool _isModelLoaded = false;
  double _temperature = 0.2;
  int _maxTokens = 128;

  bool get isModelLoaded => _isModelLoaded;

  Future<void> initModel() async {
    // Simulating llama.cpp initialization
    // 1. Load weights from assets/models/gemma.gguf
    // 2. Load grammar from assets/grammar/erp.gbnf
    // 3. Setup context
    await Future.delayed(const Duration(seconds: 3));
    _isModelLoaded = true;
  }

  Future<Map<String, dynamic>> processInstruction(String instruction) async {
    if (!_isModelLoaded) throw Exception("Modelo no cargado");

    final prompt = await rootBundle.loadString('assets/prompts/erp_prompt.txt');
    final fullPrompt = "$prompt\nUsuario: $instruction\nAssistant:";

    // Simulating inference
    await Future.delayed(const Duration(seconds: 2));

    // This would be the result of the local LLM constrained by GBNF
    if (instruction.toLowerCase().contains("coca cola")) {
      return {
        "route": "add_product",
        "name": "Coca Cola",
        "quantity": 20
      };
    }
    
    return {
      "route": "unknown",
      "data": instruction
    };
  }

  void updateSettings({double? temp, int? max}) {
    if (temp != null) _temperature = temp;
    if (max != null) _maxTokens = max;
  }
}

final aiServiceProvider = Provider((ref) => AIService());
