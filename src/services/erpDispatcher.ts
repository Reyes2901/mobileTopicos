import {
  APIResponse,
  ProductoCreate,
  VentaCreate,
  CompraCreate,
  ClienteCreate,
  inventarioApi,
  clientesApi,
  ventasApi,
  comprasApi,
  Producto,
  Cliente
} from './erpApi';

export async function dispatchAiCommand(aiJson: Record<string, any>): Promise<{
  endpoint: string;
  method: string;
  payload: object;
  response: APIResponse<unknown>;
}> {
  const route: string = aiJson.route ?? '';
  console.log(`[erpDispatcher] 📥 Ruta: "${route}"`, JSON.stringify(aiJson, null, 2));

  switch (route) {
    // ── add_product (crear producto, evita duplicados) ──────────────────────
    case 'add_product':
    case 'create_product': {
      const productName = aiJson.nombre ?? aiJson.name ?? 'Producto sin nombre';
      const payload: ProductoCreate = {
        nombre: productName,
        precio: aiJson.precio ?? aiJson.price ?? 1,
        stock: aiJson.stock ?? aiJson.quantity ?? 0,
        categoria: aiJson.categoria ?? aiJson.category ?? 'General',
        descripcion: aiJson.descripcion ?? aiJson.description ?? `Agregado por IA`,
      };

      // Verificar duplicado
      const existing = await inventarioApi.searchByName(productName);
      if (existing.success && existing.data) {
        const product = existing.data as Producto;
        return {
          endpoint: '/inventario/',
          method: 'POST',
          payload,
          response: {
            success: false,
            message: `⚠️ El producto "${productName}" ya existe (ID: ${product.id}). Usa "agregar stock" para aumentar cantidad.`,
            data: product
          }
        };
      }

      const response = await inventarioApi.create(payload);
      return { endpoint: '/inventario/', method: 'POST', payload, response };
    }

    // ── add_stock (busca producto por nombre y SUMA cantidad) ────────────────
    case 'add_stock': {
      const productName = aiJson.nombre ?? aiJson.name ?? aiJson.product_name;
      const quantity = aiJson.cantidad ?? aiJson.quantity ?? 0;

      if (!productName) {
        throw new Error('Falta el nombre del producto para actualizar stock.');
      }

      // 1. Buscar producto por nombre
      let searchResult = await inventarioApi.searchByName(productName);
      let product: Producto | null = searchResult.success && searchResult.data ? searchResult.data : null;

      // 2. Si no existe, CREARLO automáticamente (con precio y stock por defecto)
      if (!product) {
        console.log(`[erpDispatcher] Producto "${productName}" no existe. Creándolo...`);
        const newProduct = await inventarioApi.create({
          nombre: productName,
          precio: aiJson.precio ?? aiJson.price ?? 1,
          stock: 0,
          categoria: aiJson.categoria ?? aiJson.category ?? 'General',
          descripcion: `Creado automáticamente por add_stock`
        });
        if (!newProduct.success || !newProduct.data) {
          return {
            endpoint: '/inventario/',
            method: 'POST',
            payload: { nombre: productName },
            response: {
              success: false,
              message: `❌ No se pudo crear el producto "${productName}" para añadir stock.`,
              data: null
            }
          };
        }
        product = newProduct.data as Producto;
        console.log(`[erpDispatcher] Producto "${productName}" creado con ID ${product.id}.`);
      }

      // 3. Sumar stock
      const response = await inventarioApi.addStock(product.id, quantity);
      return {
        endpoint: `/inventario/${product.id}/stock`,
        method: 'PUT',
        payload: { quantity },
        response
      };
    }

    // ── update_product (actualizar precio, busca por nombre) ──────────────────
    case 'update_product': {
      const productName = aiJson.nombre ?? aiJson.name;
      const newPrice = aiJson.precio ?? aiJson.price;

      if (!productName) throw new Error('Falta el nombre del producto para actualizar.');
      const searchResult = await inventarioApi.searchByName(productName);
      if (!searchResult.success || !searchResult.data) {
        return {
          endpoint: '/inventario/search',
          method: 'GET',
          payload: { name: productName },
          response: {
            success: false,
            message: `❌ Producto "${productName}" no encontrado.`,
            data: null
          }
        };
      }
      const product = searchResult.data as Producto;
      const response = await inventarioApi.updatePrice(product.id, newPrice);
      return {
        endpoint: `/inventario/${product.id}/price`,
        method: 'PUT',
        payload: { price: newPrice },
        response
      };
    }

    // ── rename_product (cambiar nombre) ──────────────────────────────────────
    case 'rename_product': {
      const oldName = aiJson.old_name ?? aiJson.nombre_viejo;
      const newName = aiJson.new_name ?? aiJson.nombre_nuevo;
      if (!oldName || !newName) throw new Error('Se requiere old_name y new_name.');
      const searchResult = await inventarioApi.searchByName(oldName);
      if (!searchResult.success || !searchResult.data) {
        return {
          endpoint: '/inventario/search',
          method: 'GET',
          payload: { name: oldName },
          response: {
            success: false,
            message: `❌ Producto "${oldName}" no encontrado.`,
            data: null
          }
        };
      }
      const product = searchResult.data as Producto;
      const response = await inventarioApi.update(product.id, {
        nombre: newName,
        precio: product.precio,
        stock: product.stock,
        categoria: product.categoria || undefined
      });
      return {
        endpoint: `/inventario/${product.id}`,
        method: 'PUT',
        payload: { old_name: oldName, new_name: newName },
        response
      };
    }

    // ── create_customer (cliente, evita duplicados) ──────────────────────────
    case 'create_customer':
    case 'add_client': {
      const nombre = aiJson.nombre ?? aiJson.name ?? 'Cliente';
      const payload: ClienteCreate = {
        nombre,
        email: aiJson.email ?? `${nombre.toLowerCase().replace(/\s+/g, '.')}@erp.local`,
        telefono: aiJson.telefono ?? aiJson.phone ?? '00000000',
        direccion: aiJson.direccion ?? aiJson.address ?? 'Pendiente',
      };

      // Verificar duplicado
      const existing = await clientesApi.searchByName(nombre);
      if (existing.success && existing.data) {
        return {
          endpoint: '/clientes/',
          method: 'POST',
          payload,
          response: {
            success: false,
            message: `⚠️ El cliente "${nombre}" ya existe (ID: ${(existing.data as Cliente).id}).`,
            data: existing.data
          }
        };
      }

      const response = await clientesApi.create(payload);
      return { endpoint: '/clientes/', method: 'POST', payload, response };
    }

    // ── update_client (actualiza cliente, busca por nombre o ID) ──────────────
    case 'update_client':
    case 'actualizar_cliente': {
      const name = aiJson.nombre ?? aiJson.name;
      const id = aiJson.id ?? aiJson.cliente_id;

      let cliente: Cliente | null = null;
      if (id) {
        const getResult = await clientesApi.get(Number(id));
        if (getResult.success && getResult.data) cliente = getResult.data;
      }
      if (!cliente && name) {
        const searchResult = await clientesApi.searchByName(name);
        if (searchResult.success && searchResult.data) cliente = searchResult.data;
      }
      if (!cliente) {
        return {
          endpoint: '/clientes/search',
          method: 'GET',
          payload: { name: name || id },
          response: {
            success: false,
            message: `❌ Cliente "${name || id}" no encontrado.`,
            data: null
          }
        };
      }

      const updatePayload: Partial<ClienteCreate> = {
        nombre: aiJson.nuevo_nombre ?? aiJson.new_name ?? cliente.nombre,
        email: aiJson.email ?? cliente.email,
        telefono: aiJson.telefono ?? aiJson.phone ?? cliente.telefono ?? undefined,
        direccion: aiJson.direccion ?? aiJson.address ?? cliente.direccion ?? undefined,
      };
      const response = await clientesApi.update(cliente.id, updatePayload);
      return {
        endpoint: `/clientes/${cliente.id}`,
        method: 'PUT',
        payload: updatePayload,
        response
      };
    }

    // ── delete_client (elimina cliente, busca por nombre o ID) ───────────────
    case 'delete_client':
    case 'eliminar_cliente': {
      const name = aiJson.nombre ?? aiJson.name;
      const id = aiJson.id ?? aiJson.cliente_id;

      let cliente: Cliente | null = null;
      if (id) {
        const getResult = await clientesApi.get(Number(id));
        if (getResult.success && getResult.data) cliente = getResult.data;
      }
      if (!cliente && name) {
        const searchResult = await clientesApi.searchByName(name);
        if (searchResult.success && searchResult.data) cliente = searchResult.data;
      }
      if (!cliente) {
        return {
          endpoint: '/clientes/search',
          method: 'GET',
          payload: { name: name || id },
          response: {
            success: false,
            message: `❌ Cliente "${name || id}" no encontrado.`,
            data: null
          }
        };
      }
      const response = await clientesApi.delete(cliente.id);
      return {
        endpoint: `/clientes/${cliente.id}`,
        method: 'DELETE',
        payload: { id: cliente.id },
        response
      };
    }

    // ── create_sale (venta, resuelve cliente y productos) ─────────────────────
    case 'create_sale': {
      const customerName = aiJson.cliente_nombre ?? aiJson.customer_name;
      const products = aiJson.productos ?? aiJson.products ?? [];

      // 1. Resolver cliente (si no existe, CREARLO automáticamente)
      let clienteId = aiJson.cliente_id;
      if (!clienteId && customerName) {
        let clientResult = await clientesApi.searchByName(customerName);
        let cliente = clientResult.success && clientResult.data ? clientResult.data : null;
        if (!cliente) {
          console.log(`[erpDispatcher] Cliente "${customerName}" no existe. Creándolo...`);
          const newClient = await clientesApi.create({
            nombre: customerName,
            email: `${customerName.toLowerCase().replace(/\s+/g, '.')}@erp.local`,
            telefono: '00000000',
            direccion: 'Pendiente'
          });
          if (newClient.success && newClient.data) {
            cliente = newClient.data as Cliente;
          } else {
            return {
              endpoint: '/clientes/',
              method: 'POST',
              payload: { nombre: customerName },
              response: {
                success: false,
                message: `❌ No se pudo crear el cliente "${customerName}".`,
                data: null
              }
            };
          }
        }
        clienteId = (cliente as Cliente).id;
      }

      // 2. Resolver productos
      const resolvedProducts = [];
      for (const item of products) {
        const productName = item.nombre ?? item.name;
        if (!productName) continue;
        let productResult = await inventarioApi.searchByName(productName);
        let product = productResult.success && productResult.data ? productResult.data : null;

        // Si no existe, CREARLO automáticamente (con precio por defecto)
        if (!product) {
          console.log(`[erpDispatcher] Producto "${productName}" no existe. Creándolo...`);
          const newProduct = await inventarioApi.create({
            nombre: productName,
            precio: item.precio ?? item.price ?? 1,
            stock: 100,
            categoria: 'General',
            descripcion: `Creado automáticamente para venta`
          });
          if (newProduct.success && newProduct.data) {
            product = newProduct.data as Producto;
          } else {
            return {
              endpoint: '/inventario/',
              method: 'POST',
              payload: { nombre: productName },
              response: {
                success: false,
                message: `❌ No se pudo crear el producto "${productName}".`,
                data: null
              }
            };
          }
        }

        // Verificar stock
        const quantity = item.cantidad ?? item.quantity ?? 1;
        if ((product as Producto).stock < quantity) {
          return {
            endpoint: '/inventario/stock',
            method: 'GET',
            payload: { productId: (product as Producto).id, requested: quantity },
            response: {
              success: false,
              message: `❌ Stock insuficiente para "${productName}". Disponible: ${(product as Producto).stock}, solicitado: ${quantity}.`,
              data: product
            }
          };
        }
        resolvedProducts.push({
          producto_id: (product as Producto).id,
          cantidad: quantity
        });
      }

      const payload: VentaCreate = {
        cliente_id: clienteId,
        productos: resolvedProducts
      };
      const response = await ventasApi.create(payload);
      return { endpoint: '/ventas/', method: 'POST', payload, response };
    }

    // ── create_purchase (compra, resuelve productos y crea si no existen) ──────
    case 'create_purchase': {
      const supplier = aiJson.proveedor ?? aiJson.supplier ?? 'Proveedor IA';
      const products = aiJson.productos ?? aiJson.products ?? [];

      const resolvedProducts = [];
      for (const item of products) {
        const productName = item.nombre ?? item.name;
        if (!productName) continue;
        let productResult = await inventarioApi.searchByName(productName);
        let product = productResult.success && productResult.data ? productResult.data : null;

        if (!product) {
          console.log(`[erpDispatcher] Producto "${productName}" no existe. Creándolo para compra...`);
          const newProduct = await inventarioApi.create({
            nombre: productName,
            precio: item.precio_unitario ?? item.price ?? 0,
            stock: 0,
            categoria: 'General',
            descripcion: `Creado automáticamente por compra`
          });
          if (newProduct.success && newProduct.data) {
            product = newProduct.data as Producto;
          } else {
            return {
              endpoint: '/inventario/',
              method: 'POST',
              payload: { nombre: productName },
              response: {
                success: false,
                message: `❌ No se pudo crear el producto "${productName}" para la compra.`,
                data: null
              }
            };
          }
        }
        resolvedProducts.push({
          producto_id: (product as Producto).id,
          cantidad: item.cantidad ?? item.quantity ?? 1,
          precio_unitario: item.precio_unitario ?? item.price ?? 0
        });
      }

      const payload: CompraCreate = {
        proveedor: supplier,
        productos: resolvedProducts
      };
      const response = await comprasApi.create(payload);
      return { endpoint: '/compras/', method: 'POST', payload, response };
    }

    // ── search_client / buscar_cliente ────────────────────────────────────────
    case 'search_client':
    case 'buscar_cliente': {
      const nombre = aiJson.nombre ?? aiJson.name ?? '';
      const response = await clientesApi.list(0, 20, String(nombre));
      return { endpoint: '/clientes/', method: 'GET', payload: { nombre }, response };
    }

    // ── search_inventory / buscar_inventario ──────────────────────────────────
    case 'search_inventory':
    case 'buscar_inventario': {
      const search = aiJson.search ?? aiJson.nombre ?? aiJson.query ?? '';
      const response = await inventarioApi.list(0, 20, String(search));
      return { endpoint: '/inventario/', method: 'GET', payload: { search }, response };
    }

    // ── consultar_venta ───────────────────────────────────────────────────────
    case 'query_sale':
    case 'consultar_venta': {
      const id = aiJson.id ?? aiJson.venta_id;
      if (id) {
        const response = await ventasApi.get(Number(id));
        return { endpoint: `/ventas/${id}`, method: 'GET', payload: { id }, response };
      }
      const response = await ventasApi.list(0, 20);
      return { endpoint: '/ventas/', method: 'GET', payload: {}, response };
    }

    // ── consultar_compra ──────────────────────────────────────────────────────
    case 'query_purchase':
    case 'consultar_compra': {
      const id = aiJson.id ?? aiJson.compra_id;
      if (id) {
        const response = await comprasApi.get(Number(id));
        return { endpoint: `/compras/${id}`, method: 'GET', payload: { id }, response };
      }
      const response = await comprasApi.list(0, 20);
      return { endpoint: '/compras/', method: 'GET', payload: {}, response };
    }

    // ── delete_product (eliminar producto, busca por nombre o ID) ─────────────
    case 'delete_product':
    case 'eliminar_producto': {
      const name = aiJson.nombre ?? aiJson.name;
      const id = aiJson.id ?? aiJson.producto_id;

      let product: Producto | null = null;
      if (id) {
        const getResult = await inventarioApi.get(Number(id));
        if (getResult.success && getResult.data) product = getResult.data;
      }
      if (!product && name) {
        const searchResult = await inventarioApi.searchByName(name);
        if (searchResult.success && searchResult.data) product = searchResult.data;
      }
      if (!product) {
        return {
          endpoint: '/inventario/search',
          method: 'GET',
          payload: { name: name || id },
          response: {
            success: false,
            message: `❌ Producto "${name || id}" no encontrado.`,
            data: null
          }
        };
      }
      const response = await inventarioApi.delete(product.id);
      return {
        endpoint: `/inventario/${product.id}`,
        method: 'DELETE',
        payload: { id: product.id },
        response
      };
    }

    default:
      console.error(`[erpDispatcher] ❌ Ruta no reconocida: "${route}"`);
      throw new Error(`Ruta no reconocida: "${route}". Rutas válidas: add_product, add_stock, update_product, rename_product, create_customer, create_sale, create_purchase, update_client, delete_client, delete_product, buscar_cliente, buscar_inventario, consultar_venta, consultar_compra.`);
  }
}