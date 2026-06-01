// services/erp_service.dart
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class ERPService {
  final Dio _dio;
  
  ERPService(String baseUrl) : _dio = Dio(BaseOptions(
    baseUrl: baseUrl,
    connectTimeout: const Duration(seconds: 10),
    receiveTimeout: const Duration(seconds: 10),
    headers: {
      'accept': 'application/json',
      'content-type': 'application/json',
    },
  ));

  // ──────────────────────────────────────────────────────────────
  // MÉTODO ORQUESTADOR PRINCIPAL
  // ──────────────────────────────────────────────────────────────
  
  Future<Response> processAIAction(Map<String, dynamic> aiJson) async {
    final String route = aiJson['route'];
    final Map<String, dynamic> payload = aiJson['payload'];

    switch (route) {
      case 'create_sale':
        return await _orquestarVenta(payload);
      case 'create_customer':
        return await _orquestarCliente(payload);
      case 'add_product':
        return await _orquestarCrearProducto(payload);
      case 'update_product':
        return await _orquestarActualizarProducto(payload);
      case 'delete_product':
        return await _orquestarEliminarProducto(payload);
      case 'add_stock':
        return await _orquestarAñadirStock(payload);
      case 'create_purchase':
        return await _orquestarCompra(payload);
      case 'update_customer':
        return await _orquestarActualizarCliente(payload);
      case 'delete_customer':
        return await _orquestarEliminarCliente(payload);
      default:
        throw Exception("Ruta de comando '$route' no soportada.");
    }
  }

  // ──────────────────────────────────────────────────────────────
  // VENTAS
  // ──────────────────────────────────────────────────────────────

  Future<Response> _orquestarVenta(Map<String, dynamic> payload) async {
    final String clienteNombre = payload['cliente_nombre'];
    final String productoNombre = payload['producto_nombre'];
    final int cantidad = payload['cantidad'];

    // 1. Verificar cliente
    final cliente = await _buscarClientePorNombre(clienteNombre);
    if (cliente == null) {
      throw Exception("❌ El cliente '$clienteNombre' no existe. Créalo primero con 'crear cliente $clienteNombre'");
    }

    // 2. Verificar producto y stock
    final producto = await _buscarProductoPorNombre(productoNombre);
    if (producto == null) {
      throw Exception("❌ El producto '$productoNombre' no existe. Créalo primero.");
    }

    final int stockActual = producto['stock'] as int;
    if (stockActual < cantidad) {
      throw Exception("❌ Stock insuficiente para '$productoNombre'. Disponible: $stockActual, Solicitado: $cantidad");
    }

    // 3. Crear venta
    try {
      final response = await _dio.post('/ventas/', data: {
        "cliente_id": cliente['id'],
        "productos": [
          {
            "producto_id": producto['id'],
            "cantidad": cantidad
          }
        ]
      });
      return response;
    } on DioException catch (e) {
      final mensaje = e.response?.data['detail']?['message'] ?? e.response?.data['message'] ?? "Error en venta";
      throw Exception("❌ $mensaje");
    }
  }

  // ──────────────────────────────────────────────────────────────
  // PRODUCTOS - CRUD COMPLETO
  // ──────────────────────────────────────────────────────────────

  /// Crear producto con verificación de duplicado
  Future<Response> _orquestarCrearProducto(Map<String, dynamic> payload) async {
    final String nombre = payload['name'] ?? payload['nombre'];
    
    // VERIFICAR SI YA EXISTE
    final existente = await _buscarProductoPorNombre(nombre);
    if (existente != null) {
      throw Exception("⚠️ EL PRODUCTO '$nombre' YA EXISTE (ID: ${existente['id']}, Stock: ${existente['stock']}). Usa 'actualizar stock' o 'añadir stock' en su lugar.");
    }
    
    try {
      final response = await _dio.post('/inventario/', data: {
        'nombre': nombre,
        'precio': payload['price'] ?? payload['precio'] ?? 10.0,
        'stock': payload['stock'] ?? payload['quantity'] ?? 0,
        'categoria': payload['category'] ?? payload['categoria'] ?? 'General',
        'descripcion': payload['description'] ?? payload['descripcion'] ?? 'Creado por IA'
      });
      return response;
    } on DioException catch (e) {
      throw Exception("❌ Error al crear producto: ${e.response?.data}");
    }
  }

  /// Actualizar producto (precio, nombre, categoría)
  Future<Response> _orquestarActualizarProducto(Map<String, dynamic> payload) async {
    final dynamic identifier = payload['id'] ?? payload['producto_id'];
    final String? nombre = payload['name'] ?? payload['nombre'];
    final double? precio = payload['price'] ?? payload['precio'];
    
    Map<String, dynamic>? producto;
    
    // Buscar por ID o por nombre
    if (identifier is int) {
      producto = await _obtenerProductoPorId(identifier);
    } else if (nombre != null) {
      producto = await _buscarProductoPorNombre(nombre);
    }
    
    if (producto == null) {
      throw Exception("❌ Producto no encontrado");
    }
    
    try {
      final response = await _dio.put('/inventario/${producto['id']}', data: {
        'nombre': nombre ?? producto['nombre'],
        'precio': precio ?? producto['precio'],
        'stock': producto['stock'],
        'categoria': payload['category'] ?? producto['categoria'],
        'descripcion': payload['description'] ?? producto['descripcion']
      });
      return response;
    } on DioException catch (e) {
      throw Exception("❌ Error al actualizar producto: ${e.response?.data}");
    }
  }

  /// Añadir stock a producto existente
  Future<Response> _orquestarAñadirStock(Map<String, dynamic> payload) async {
    final String nombre = payload['name'] ?? payload['producto_nombre'];
    final int cantidad = payload['quantity'] ?? payload['cantidad'];
    
    final producto = await _buscarProductoPorNombre(nombre);
    if (producto == null) {
      throw Exception("❌ Producto '$nombre' no encontrado");
    }
    
    final int nuevoStock = (producto['stock'] as int) + cantidad;
    
    try {
      final response = await _dio.put('/inventario/${producto['id']}', data: {
        'nombre': producto['nombre'],
        'precio': producto['precio'],
        'stock': nuevoStock,
        'categoria': producto['categoria'],
        'descripcion': producto['descripcion']
      });
      return response;
    } on DioException catch (e) {
      throw Exception("❌ Error al añadir stock: ${e.response?.data}");
    }
  }

  /// Eliminar producto
  Future<Response> _orquestarEliminarProducto(Map<String, dynamic> payload) async {
    final dynamic identifier = payload['id'] ?? payload['producto_id'];
    final String? nombre = payload['name'] ?? payload['nombre'];
    
    int? productoId;
    
    if (identifier is int) {
      productoId = identifier;
    } else if (nombre != null) {
      final producto = await _buscarProductoPorNombre(nombre);
      if (producto == null) {
        throw Exception("❌ Producto '$nombre' no encontrado");
      }
      productoId = producto['id'];
    }
    
    if (productoId == null) {
      throw Exception("❌ Se requiere id o nombre del producto");
    }
    
    try {
      return await _dio.delete('/inventario/$productoId');
    } on DioException catch (e) {
      throw Exception("❌ Error al eliminar producto: ${e.response?.data}");
    }
  }

  // ──────────────────────────────────────────────────────────────
  // COMPRAS (Añade stock automáticamente vía backend)
  // ──────────────────────────────────────────────────────────────

  Future<Response> _orquestarCompra(Map<String, dynamic> payload) async {
    final String proveedor = payload['supplier'] ?? payload['proveedor'];
    final String productoNombre = payload['product_name'] ?? payload['producto_nombre'];
    final int cantidad = payload['quantity'] ?? payload['cantidad'];
    final double precioUnitario = payload['price'] ?? payload['precio_unitario'];
    
    // Verificar que el producto existe
    final producto = await _buscarProductoPorNombre(productoNombre);
    if (producto == null) {
      throw Exception("❌ Producto '$productoNombre' no existe. Créalo primero.");
    }
    
    try {
      final response = await _dio.post('/compras/', data: {
        'proveedor': proveedor,
        'productos': [
          {
            'producto_id': producto['id'],
            'cantidad': cantidad,
            'precio_unitario': precioUnitario
          }
        ]
      });
      return response;
    } on DioException catch (e) {
      throw Exception("❌ Error al registrar compra: ${e.response?.data}");
    }
  }

  // ──────────────────────────────────────────────────────────────
  // CLIENTES - CRUD COMPLETO
  // ──────────────────────────────────────────────────────────────

  Future<Response> _orquestarCliente(Map<String, dynamic> payload) async {
    final String nombre = payload['name'] ?? payload['nombre'];
    
    // VERIFICAR SI YA EXISTE
    final existente = await _buscarClientePorNombre(nombre);
    if (existente != null) {
      throw Exception("⚠️ El cliente '$nombre' YA EXISTE (ID: ${existente['id']}). Usa 'actualizar cliente' si quieres modificar sus datos.");
    }
    
    try {
      final response = await _dio.post('/clientes/', data: {
        "nombre": nombre,
        "telefono": payload['phone'] ?? payload['telefono'] ?? "00000000",
        "email": payload['email'] ?? "${nombre.toLowerCase().replaceAll(' ', '')}@mail.com",
        "direccion": payload['address'] ?? payload['direccion'] ?? "Registrado por IA"
      });
      return response;
    } on DioException catch (e) {
      throw Exception("❌ Error al crear cliente: ${e.response?.data}");
    }
  }

  Future<Response> _orquestarActualizarCliente(Map<String, dynamic> payload) async {
    final dynamic identifier = payload['id'] ?? payload['cliente_id'];
    final String? nombre = payload['name'] ?? payload['nombre'];
    
    Map<String, dynamic>? cliente;
    
    if (identifier is int) {
      cliente = await _obtenerClientePorId(identifier);
    } else if (nombre != null) {
      cliente = await _buscarClientePorNombre(nombre);
    }
    
    if (cliente == null) {
      throw Exception("❌ Cliente no encontrado");
    }
    
    try {
      final response = await _dio.put('/clientes/${cliente['id']}', data: {
        'nombre': nombre ?? cliente['nombre'],
        'telefono': payload['phone'] ?? cliente['telefono'],
        'email': payload['email'] ?? cliente['email'],
        'direccion': payload['address'] ?? cliente['direccion']
      });
      return response;
    } on DioException catch (e) {
      throw Exception("❌ Error al actualizar cliente: ${e.response?.data}");
    }
  }

  Future<Response> _orquestarEliminarCliente(Map<String, dynamic> payload) async {
    final dynamic identifier = payload['id'] ?? payload['cliente_id'];
    final String? nombre = payload['name'] ?? payload['nombre'];
    
    int? clienteId;
    
    if (identifier is int) {
      clienteId = identifier;
    } else if (nombre != null) {
      final cliente = await _buscarClientePorNombre(nombre);
      if (cliente == null) {
        throw Exception("❌ Cliente '$nombre' no encontrado");
      }
      clienteId = cliente['id'];
    }
    
    if (clienteId == null) {
      throw Exception("❌ Se requiere id o nombre del cliente");
    }
    
    try {
      return await _dio.delete('/clientes/$clienteId');
    } on DioException catch (e) {
      throw Exception("❌ Error al eliminar cliente: ${e.response?.data}");
    }
  }

  // ──────────────────────────────────────────────────────────────
  // MÉTODOS DE CONSULTA (Para pantallas)
  // ──────────────────────────────────────────────────────────────

  Future<List<dynamic>> getCustomers() async {
    try {
      final response = await _dio.get('/clientes/');
      return response.data['data'] as List;
    } catch (e) {
      return [];
    }
  }

  Future<List<dynamic>> getInventory() async {
    try {
      final response = await _dio.get('/inventario/');
      return response.data['data'] as List;
    } catch (e) {
      return [];
    }
  }

  // ──────────────────────────────────────────────────────────────
  // MÉTODOS PRIVADOS DE BÚSQUEDA (para verificar existencia)
  // ──────────────────────────────────────────────────────────────

  /// Buscar producto por nombre (búsqueda exacta)
  Future<Map<String, dynamic>?> _buscarProductoPorNombre(String nombre) async {
    try {
      final response = await _dio.get('/inventario/', queryParameters: {
        'search': nombre,
        'limit': 10
      });
      
      final List productos = response.data['data'] as List;
      
      // Búsqueda exacta (insensible a mayúsculas)
      for (var p in productos) {
        if (p['nombre'].toString().toLowerCase() == nombre.toLowerCase()) {
          return p;
        }
      }
      
      // Si no hay exacto, devolver el primero que coincida parcialmente
      return productos.isNotEmpty ? productos.first : null;
    } catch (e) {
      return null;
    }
  }

  /// Obtener producto por ID
  Future<Map<String, dynamic>?> _obtenerProductoPorId(int id) async {
    try {
      final response = await _dio.get('/inventario/$id');
      return response.data['data'];
    } catch (e) {
      return null;
    }
  }

  /// Buscar cliente por nombre
  Future<Map<String, dynamic>?> _buscarClientePorNombre(String nombre) async {
    try {
      final response = await _dio.get('/clientes/', queryParameters: {
        'nombre': nombre,
        'limit': 5
      });
      
      final List clientes = response.data['data'] as List;
      
      for (var c in clientes) {
        if (c['nombre'].toString().toLowerCase() == nombre.toLowerCase()) {
          return c;
        }
      }
      
      return clientes.isNotEmpty ? clientes.first : null;
    } catch (e) {
      return null;
    }
  }

  /// Obtener cliente por ID
  Future<Map<String, dynamic>?> _obtenerClientePorId(int id) async {
    try {
      final response = await _dio.get('/clientes/$id');
      return response.data['data'];
    } catch (e) {
      return null;
    }
  }
}

// ──────────────────────────────────────────────────────────────
// PROVIDER RIVERPOD
// ──────────────────────────────────────────────────────────────

final erpServiceProvider = Provider((ref) {
  // Usar URL de tu API Gateway (sin /api al final porque ya está en las llamadas)
  return ERPService("https://0yu1n0i0hj.execute-api.us-east-1.amazonaws.com");
});