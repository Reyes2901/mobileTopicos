import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class ERPService {
  final Dio _dio;
  
  ERPService(String baseUrl) : _dio = Dio(BaseOptions(
    baseUrl: baseUrl,
    connectTimeout: const Duration(seconds: 5),
    receiveTimeout: const Duration(seconds: 3),
  ));

  Future<Response> sendAction(Map<String, dynamic> data) async {
    final String route = data['route'];
    // Redirigir al endpoint correcto basado en el route del JSON generado por IA
    return await _dio.post('/$route', data: data);
  }

  Future<List<dynamic>> getCustomers() async {
    final response = await _dio.get('/customers');
    return response.data;
  }
}

final erpServiceProvider = Provider((ref) {
  // En una app real, esto podría venir de una configuración de usuario
  return ERPService("http://192.168.1.10:8000/api");
});
