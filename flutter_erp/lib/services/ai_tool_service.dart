// services/ai_tool_service.dart
import 'dart:convert';
import 'package:dio/dio.dart';
import 'erp_service.dart'; // Tu servicio ERP existente

class AIToolService {
  final ERPService _erp = ERPService();
  final Dio _dio = Dio(BaseOptions(
    baseUrl: 'http://127.0.0.1:3000', // Backend ERP
    connectTimeout: const Duration(seconds: 10),
  ));

  // ──────────────────────────────────────────────────────────────
  // DEFINICIÓN DE TOOLS (para enviar al modelo)
  // ──────────────────────────────────────────────────────────────
  
  String getToolsDefinition() {
    return '''
Herramientas disponibles (tools):

1. search_product_by_name
   Descripción: Busca un producto por su nombre antes de crearlo
   Parámetros: {"name": "string"}
   Uso: {"tool": "search_product_by_name", "parameters": {"name": "nombre_producto"}}

2. check_product_exists
   Descripción: Verifica si un producto ya existe en el inventario
   Parámetros: {"name": "string"}
   Uso: {"tool": "check_product_exists", "parameters": {"name": "nombre_producto"}}

3. create_product_safe
   Descripción: Crea un producto SOLO si no existe (verifica automáticamente)
   Parámetros: {"name": "string", "price": number, "stock": number, "category": "string"}
   Uso: {"tool": "create_product_safe", "parameters": {...}}

4. update_product_stock
   Descripción: Actualiza el stock de un producto existente (suma al actual)
   Parámetros: {"product_id": number, "additional_quantity": number}
   Uso: {"tool": "update_product_stock", "parameters": {...}}

5. search_client_by_name
   Descripción: Busca un cliente por su nombre
   Parámetros: {"name": "string"}
   Uso: {"tool": "search_client_by_name", "parameters": {"name": "nombre_cliente"}}

6. create_client_safe
   Descripción: Crea un cliente SOLO si no existe
   Parámetros: {"name": "string", "phone": "string", "email": "string", "address": "string"}
   Uso: {"tool": "create_client_safe", "parameters": {...}}

7. check_stock_before_sale
   Descripción: Verifica si hay suficiente stock para una venta
   Parámetros: {"product_name": "string", "quantity": number}
   Uso: {"tool": "check_stock_before_sale", "parameters": {...}}

REGLAS OBLIGATORIAS:
⚠️ ANTES de crear un producto, DEBES usar search_product_by_name
⚠️ Si el producto existe, NO lo crees, pregunta al usuario si quiere actualizar stock
⚠️ SOLO usa create_product_safe cuando el producto NO existe
''';
  }

  // ──────────────────────────────────────────────────────────────
  // EJECUCIÓN DE TOOLS
  // ──────────────────────────────────────────────────────────────
  
  Future<Map<String, dynamic>> executeTool(
    String toolName, 
    Map<String, dynamic> parameters
  ) async {
    switch (toolName) {
      case "search_product_by_name":
        return await _searchProductByName(parameters['name']);
        
      case "check_product_exists":
        return await _checkProductExists(parameters['name']);
        
      case "create_product_safe":
        return await _createProductSafe(parameters);
        
      case "update_product_stock":
        return await _updateProductStock(
          parameters['product_id'], 
          parameters['additional_quantity']
        );
        
      case "search_client_by_name":
        return await _searchClientByName(parameters['name']);
        
      case "create_client_safe":
        return await _createClientSafe(parameters);
        
      case "check_stock_before_sale":
        return await _checkStockBeforeSale(
          parameters['product_name'],
          parameters['quantity']
        );
        
      default:
        return {
          "error": true,
          "message": "Tool desconocido: $toolName"
        };
    }
  }

  // ──────────────────────────────────────────────────────────────
  // IMPLEMENTACIÓN DE CADA TOOL
  // ──────────────────────────────────────────────────────────────

  /// Tool 1: Buscar producto por nombre
  Future<Map<String, dynamic>> _searchProductByName(String name) async {
    try {
      final response = await _dio.get('/api/inventario/', queryParameters: {
        'search': name,
        'limit': 10
      });
      
      if (response.statusCode == 200 && response.data['success'] == true) {
        final productos = response.data['data'] as List;
        
        // Búsqueda exacta (insensible a mayúsculas)
        final exactMatch = productos.firstWhere(
          (p) => p['nombre'].toString().toLowerCase() == name.toLowerCase(),
          orElse: () => null
        );
        
        if (exactMatch != null) {
          return {
            "found": true,
            "exact_match": true,
            "product": {
              "id": exactMatch['id'],
              "name": exactMatch['nombre'],
              "price": exactMatch['precio'],
              "stock": exactMatch['stock'],
              "category": exactMatch['categoria']
            }
          };
        } else if (productos.isNotEmpty) {
          return {
            "found": true,
            "exact_match": false,
            "similar_products": productos.map((p) => ({
              "id": p['id'],
              "name": p['nombre'],
              "stock": p['stock']
            })).toList()
          };
        }
      }
      
      return {
        "found": false,
        "message": "No se encontró ningún producto con nombre '$name'"
      };
    } catch (e) {
      return {
        "error": true,
        "message": "Error al buscar producto: $e"
      };
    }
  }

  /// Tool 2: Verificar si producto existe
  Future<Map<String, dynamic>> _checkProductExists(String name) async {
    final searchResult = await _searchProductByName(name);
    
    if (searchResult['found'] == true && searchResult['exact_match'] == true) {
      return {
        "exists": true,
        "product": searchResult['product'],
        "suggestion": "¿Deseas actualizar el stock de este producto o crear uno nuevo con otro nombre?"
      };
    }
    
    return {
      "exists": false,
      "message": "El producto '$name' no existe. Puedes crearlo."
    };
  }

  /// Tool 3: Crear producto solo si no existe (UPSERT seguro)
  Future<Map<String, dynamic>> _createProductSafe(Map<String, dynamic> data) async {
    // PRIMERO: Verificar si ya existe
    final check = await _checkProductExists(data['name']);
    
    if (check['exists'] == true) {
      final product = check['product'];
      return {
        "success": false,
        "error": "PRODUCT_ALREADY_EXISTS",
        "message": "El producto '${data['name']}' YA EXISTE (ID: ${product['id']}, Stock actual: ${product['stock']})",
        "existing_product": product,
        "suggested_action": "Usa update_product_stock para incrementar el stock existente"
      };
    }
    
    // SEGUNDO: Crear el producto (no existe)
    try {
      final response = await _dio.post('/api/inventario/', data: {
        'nombre': data['name'],
        'precio': data['price'],
        'stock': data['stock'] ?? 0,
        'categoria': data['category'],
        'descripcion': data['description'] ?? ''
      });
      
      if (response.statusCode == 201 && response.data['success'] == true) {
        return {
          "success": true,
          "action": "created",
          "product": response.data['data'],
          "message": "✅ Producto '${data['name']}' creado exitosamente"
        };
      }
      
      return {
        "success": false,
        "error": "CREATE_FAILED",
        "message": "Error al crear producto: ${response.data['message']}"
      };
    } catch (e) {
      return {
        "success": false,
        "error": "NETWORK_ERROR",
        "message": "Error de conexión: $e"
      };
    }
  }

  /// Tool 4: Actualizar stock de producto existente
  Future<Map<String, dynamic>> _updateProductStock(int productId, int additionalQuantity) async {
    try {
      // Obtener producto actual
      final getResponse = await _dio.get('/api/inventario/$productId');
      
      if (getResponse.statusCode != 200 || getResponse.data['success'] != true) {
        return {
          "success": false,
          "error": "PRODUCT_NOT_FOUND",
          "message": "Producto con ID $productId no encontrado"
        };
      }
      
      final currentProduct = getResponse.data['data'];
      final newStock = currentProduct['stock'] + additionalQuantity;
      
      // Actualizar stock
      final updateResponse = await _dio.put('/api/inventario/$productId', data: {
        ...currentProduct,
        'stock': newStock
      });
      
      if (updateResponse.statusCode == 200 && updateResponse.data['success'] == true) {
        return {
          "success": true,
          "action": "updated",
          "product": updateResponse.data['data'],
          "message": "✅ Stock actualizado: ${currentProduct['nombre']} ahora tiene $newStock unidades (anterior: ${currentProduct['stock']}, añadido: $additionalQuantity)"
        };
      }
      
      return {
        "success": false,
        "error": "UPDATE_FAILED",
        "message": "Error al actualizar stock"
      };
    } catch (e) {
      return {
        "success": false,
        "error": "NETWORK_ERROR",
        "message": "Error: $e"
      };
    }
  }

  /// Tool 5: Buscar cliente por nombre
  Future<Map<String, dynamic>> _searchClientByName(String name) async {
    try {
      final response = await _dio.get('/api/clientes/', queryParameters: {
        'nombre': name,
        'limit': 5
      });
      
      if (response.statusCode == 200 && response.data['success'] == true) {
        final clientes = response.data['data'] as List;
        final exactMatch = clientes.firstWhere(
          (c) => c['nombre'].toString().toLowerCase() == name.toLowerCase(),
          orElse: () => null
        );
        
        if (exactMatch != null) {
          return {
            "found": true,
            "client": {
              "id": exactMatch['id'],
              "name": exactMatch['nombre'],
              "phone": exactMatch['telefono'],
              "email": exactMatch['email']
            }
          };
        }
      }
      
      return {
        "found": false,
        "message": "Cliente '$name' no encontrado"
      };
    } catch (e) {
      return {
        "error": true,
        "message": "Error al buscar cliente: $e"
      };
    }
  }

  /// Tool 6: Crear cliente solo si no existe
  Future<Map<String, dynamic>> _createClientSafe(Map<String, dynamic> data) async {
    final check = await _searchClientByName(data['name']);
    
    if (check['found'] == true) {
      return {
        "success": false,
        "error": "CLIENT_ALREADY_EXISTS",
        "message": "El cliente '${data['name']}' ya existe",
        "existing_client": check['client']
      };
    }
    
    try {
      final response = await _dio.post('/api/clientes/', data: {
        'nombre': data['name'],
        'telefono': data['phone'],
        'email': data['email'],
        'direccion': data['address']
      });
      
      if (response.statusCode == 201 && response.data['success'] == true) {
        return {
          "success": true,
          "action": "created",
          "client": response.data['data'],
          "message": "✅ Cliente '${data['name']}' creado exitosamente"
        };
      }
      
      return {
        "success": false,
        "error": "CREATE_FAILED",
        "message": "Error al crear cliente"
      };
    } catch (e) {
      return {
        "success": false,
        "error": "NETWORK_ERROR",
        "message": "Error: $e"
      };
    }
  }

  /// Tool 7: Verificar stock antes de vender
  Future<Map<String, dynamic>> _checkStockBeforeSale(String productName, int requestedQuantity) async {
    final search = await _searchProductByName(productName);
    
    if (search['found'] != true || search['exact_match'] != true) {
      return {
        "available": false,
        "error": "PRODUCT_NOT_FOUND",
        "message": "Producto '$productName' no encontrado"
      };
    }
    
    final product = search['product'];
    final availableStock = product['stock'] as int;
    
    if (availableStock >= requestedQuantity) {
      return {
        "available": true,
        "product": product,
        "message": "✅ Stock suficiente. Disponible: $availableStock, Solicitado: $requestedQuantity"
      };
    } else {
      return {
        "available": false,
        "product": product,
        "shortage": requestedQuantity - availableStock,
        "message": "❌ Stock insuficiente. Disponible: $availableStock, Solicitado: $requestedQuantity. Faltan ${requestedQuantity - availableStock} unidades."
      };
    }
  }
}