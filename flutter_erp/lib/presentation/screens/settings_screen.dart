import 'package:flutter/material.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text("Configuración IA")),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text("LOCAL LLM SETTINGS", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Colors.grey)),
          const SizedBox(height: 16),
          ListTile(
            title: const Text("Temperatura"),
            subtitle: Slider(value: 0.2, onChanged: (v){}),
          ),
          ListTile(
            title: const Text("Modelo"),
            subtitle: const Text("Gemma-2-2b-it-Q4_K_M.gguf"),
            trailing: const Icon(Icons.file_download_done, color: Colors.green),
          ),
          const Divider(),
          const Text("BACKEND", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Colors.grey)),
          const SizedBox(height: 16),
          const TextField(
            decoration: InputDecoration(
              labelText: "ERP Python URL",
              hintText: "https://0yu1n0i0hj.execute-api.us-east-1.amazonaws.com/api",
            ),
          ),
          const SizedBox(height: 32),
          ElevatedButton(
            onPressed: () {},
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red[50], foregroundColor: Colors.red),
            child: const Text("Cerrar Sesión"),
          )
        ],
      ),
    );
  }
}
