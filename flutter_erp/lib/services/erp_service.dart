import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class ERPService {
  final Dio _dio;
  
  ERPService(String baseUrl) : _dio = Dio(BaseOptions(
    baseUrl: baseUrl,
    connectTimeout: const Duration(seconds: 5),
    receiveTimeout: const Duration(seconds: 5), // Subido a 5 para dar margen a la BD local
    headers: {
      'accept': 'application/json',
      'content-type': 'application/json',
    },
  ));

  /// Método Orquestador para los comandos de la IA Local
  /// Traduce los nombres del JSON a IDs y golpea el endpoint correcto del ERP
  Future<Response> processAIAction(Map<String, dynamic> aiJson) async {
    final String route = aiJson['route'];
    final Map<String, dynamic> payload = aiJson['payload'];

    if (route == 'create_sale') {
      return await _orquestarVenta(payload);
    } else if (route == 'create_customer') {
      return await _orquestarCliente(payload);
    } else {
      throw Exception("Ruta de comando '$route' no soportada actualmente.");
    }
  }

  /// Lógica privada para resolver e insertar una Venta
  Future<Response> _orquestarVenta(Map<String, dynamic> payload) async {
    final String clienteNombre = payload['cliente_nombre'];
    final String productoNombre = payload['producto_nombre'];
    final int cantidad = payload['cantidad'];

    try {
      // 1. Resolver Cliente: GET /clientes/?nombre=...
      final resCliente = await _dio.get('/clientes/', queryParameters: {'nombre': clienteNombre, 'limit': 1});
      final listaClientes = resCliente.data['data'] as List;
      if (listaClientes.isEmpty) {
        throw Exception("El cliente '$clienteNombre' no existe.");
      }
      final int clienteId = listaClientes.first['id'];

      // 2. Resolver Producto: GET /inventario/?search=...
      final resProducto = await _dio.get('/inventario/', queryParameters: {'search': productoNombre, 'limit': 1});
      final listaProductos = resProducto.data['data'] as List;
      if (listaProductos.isEmpty) {
        throw Exception("El producto '$productoNombre' no está en el inventario.");
      }
      final int productoId = listaProductos.first['id'];

      // 3. Payload final con IDs numéricos para tu FastAPI estructurado
      final Map<String, dynamic> backendPayload = {
        "cliente_id": clienteId,
        "productos": [
          {
            "producto_id": productoId,
            "cantidad": cantidad
          }
        ]
      };

      // 4. Enviar al endpoint real verificado en la Fase 1
      return await _dio.post('/ventas/', data: backendPayload);

    } on DioException catch (e) {
      // Atrapa errores del backend (ej: 400 stock insuficiente)
      final mensaje = e.response?.data['detail']?['message'] ?? "Error en el módulo de ventas.";
      throw Exception(mensaje);
    }
  }

  /// Lógica privada para insertar un Cliente desde la IA
  Future<Response> _orquestarCliente(Map<String, dynamic> payload) async {
    try {
      final Map<String, dynamic> backendPayload = {
        "nombre": payload['nombre'],
        "telefono": "00000000", // Valores por defecto requeridos por tu schema
        "email": "${payload['nombre'].toString().toLowerCase().replaceAll(' ', '')}@mail.com",
        "direccion": "Registrado por IA"
      };
      return await _dio.post('/clientes/', data: backendPayload);
    } on DioException catch (e) {
      throw Exception("Error al crear cliente: ${e.response?.data}");
    }
  }

  // --- MÉTODOS DE CONSULTA GENERAL (Para las pantallas del ERP) ---

  /// Obtiene la lista completa de clientes (Corregido el endpoint a español)
  Future<List<dynamic>> getCustomers() async {
    try {
      final response = await _dio.get('/clientes/');
      return response.data['data'] as List; // Mapea directo al array de tu APIResponse
    } catch (e) {
      return [];
    }
  }

  /// Obtiene la lista completa de productos del inventario
  Future<List<dynamic>> getInventory() async {
    try {
      final response = await _dio.get('/inventario/');
      return response.data['data'] as List;
    } catch (e) {
      return [];
    }
  }
}

// --- PROVEEDOR RIVERPOD ---
final erpServiceProvider = Provider((ref) {
  // Ajustado a la IP de red local que usa tu backend y agregando el prefijo /api
  return ERPService("https://0yu1n0i0hj.execute-api.us-east-1.amazonaws.com/api"); 
});