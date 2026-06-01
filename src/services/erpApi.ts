/**
 * erpApi.ts
 * Capa de acceso al backend ERP (FastAPI / OAS 3.1).
 *
 * Esquema APIResponse:
 *   { success: boolean, message: string, data: T | null }
 *
 * URL base:
 *   - Navegador local  → http://localhost:8000/api
 *   - Emulador Android → http://10.0.2.2:8000/api
 *   - Dispositivo real → http://<LAN_IP>:8000/api
 */

// ─── Config ──────────────────────────────────────────────────────────────────
export const API_BASE = import.meta.env.VITE_API_URL || 'http://192.168.0.9:8000/api';

// ─── Generic APIResponse wrapper ─────────────────────────────────────────────
export interface APIResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T | null;
}

// ─── Domain types (mirror Pydantic schemas) ───────────────────────────────────
export interface Cliente {
  id: number;
  nombre: string;
  email: string;
  telefono?: string | null;
  direccion?: string | null;
  created_at: string;
}

export interface ClienteCreate {
  nombre: string;
  email: string;
  telefono?: string;
  direccion?: string;
}

export interface Producto {
  id: number;
  nombre: string;
  descripcion?: string | null;
  precio: number;
  stock: number;
  categoria?: string | null;
  created_at: string;
}

export interface ProductoCreate {
  nombre: string;
  precio: number;
  stock: number;
  descripcion?: string;
  categoria?: string;
}

export interface DetalleVentaResponse {
  id: number;
  producto_id: number;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface Venta {
  id: number;
  cliente_id: number;
  total: number;
  created_at: string;
  detalles: DetalleVentaResponse[];
}

export interface VentaCreate {
  cliente_id: number;
  productos: { producto_id: number; cantidad: number }[];
}

export interface DetalleCompraResponse {
  id: number;
  producto_id: number;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

export interface Compra {
  id: number;
  proveedor: string;
  total: number;
  created_at: string;
  detalles: DetalleCompraResponse[];
}

export interface CompraCreate {
  proveedor: string;
  productos: { producto_id: number; cantidad: number; precio_unitario: number }[];
}

// ─── Low-level fetch helper ───────────────────────────────────────────────────
async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<APIResponse<T>> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  const body: APIResponse<T> = await res.json();

  if (!res.ok) {
    const detail = (body as any).detail;
    const msg =
      detail?.message ?? (body as any).message ?? `HTTP ${res.status}`;
    throw new ApiError(msg, res.status, detail ?? body);
  }

  return body;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// ─── HEALTH CHECK ─────────────────────────────────────────────────────────────
export async function healthCheck(): Promise<boolean> {
  try {
    const base = API_BASE.replace(/\/api$/, '');
    const res = await fetch(`${base}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ─── CLIENTES ─────────────────────────────────────────────────────────────────
export const clientesApi = {
  list: (skip = 0, limit = 100, nombre?: string) =>
    apiFetch<Cliente[]>(`/clientes/?skip=${skip}&limit=${limit}${nombre ? `&nombre=${encodeURIComponent(nombre)}` : ''}`),

  get: (id: number) =>
    apiFetch<Cliente>(`/clientes/${id}`),

  create: (payload: ClienteCreate) =>
    apiFetch<Cliente>('/clientes/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (id: number, payload: Partial<ClienteCreate>) =>
    apiFetch<Cliente>(`/clientes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  delete: (id: number) =>
    apiFetch<null>(`/clientes/${id}`, { method: 'DELETE' }),

  searchByName: async (nombre: string): Promise<APIResponse<Cliente | null>> => {
    try {
      const response = await clientesApi.list(0, 5, nombre);
      if (response.success && response.data) {
        const clientes = response.data as Cliente[];
        const exactMatch = clientes.find(
          c => c.nombre.toLowerCase() === nombre.toLowerCase()
        );
        return {
          success: true,
          message: exactMatch ? 'Cliente encontrado' : 'Cliente no encontrado',
          data: exactMatch || null
        };
      }
      return {
        success: false,
        message: 'Cliente no encontrado',
        data: null
      };
    } catch (error) {
      return {
        success: false,
        message: String(error),
        data: null
      };
    }
  }
};

// ─── INVENTARIO ───────────────────────────────────────────────────────────────
export const inventarioApi = {
  list: (skip = 0, limit = 100, search?: string) =>
    apiFetch<Producto[]>(`/inventario/?skip=${skip}&limit=${limit}${search ? `&search=${encodeURIComponent(search)}` : ''}`),

  get: (id: number) =>
    apiFetch<Producto>(`/inventario/${id}`),

  create: (payload: ProductoCreate) =>
    apiFetch<Producto>('/inventario/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  update: (id: number, payload: Partial<ProductoCreate>) =>
    apiFetch<Producto>(`/inventario/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  delete: (id: number) =>
    apiFetch<null>(`/inventario/${id}`, { method: 'DELETE' }),

  searchByName: async (nombre: string): Promise<APIResponse<Producto | null>> => {
    try {
      const response = await inventarioApi.list(0, 10, nombre);
      if (response.success && response.data) {
        const productos = response.data as Producto[];
        const exactMatch = productos.find(
          p => p.nombre.toLowerCase() === nombre.toLowerCase()
        );
        return {
          success: true,
          message: exactMatch ? 'Producto encontrado' : 'Producto no encontrado',
          data: exactMatch || null
        };
      }
      return {
        success: false,
        message: 'Producto no encontrado',
        data: null
      };
    } catch (error) {
      return {
        success: false,
        message: String(error),
        data: null
      };
    }
  },

  addStock: async (id: number, quantity: number): Promise<APIResponse<Producto>> => {
    try {
      const current = await inventarioApi.get(id);
      if (!current.success || !current.data) {
        return {
          success: false,
          message: 'Producto no encontrado',
          data: null
        };
      }

      const product = current.data as Producto;
      const newStock = product.stock + quantity;

      const response = await inventarioApi.update(id, {
        nombre: product.nombre,
        precio: product.precio,
        stock: newStock,
        categoria: product.categoria || undefined,
        descripcion: product.descripcion || undefined,
      });

      return {
        success: response.success,
        message: response.message || `✅ Stock actualizado: ${product.nombre} ahora tiene ${newStock} unidades (anterior: ${product.stock}, añadido: ${quantity})`,
        data: response.data
      };
    } catch (error) {
      return {
        success: false,
        message: String(error),
        data: null
      };
    }
  },

  updatePrice: async (id: number, price: number): Promise<APIResponse<Producto>> => {
    try {
      const current = await inventarioApi.get(id);
      if (!current.success || !current.data) {
        return {
          success: false,
          message: 'Producto no encontrado',
          data: null
        };
      }

      const product = current.data as Producto;

      const response = await inventarioApi.update(id, {
        nombre: product.nombre,
        precio: price,
        stock: product.stock,
        categoria: product.categoria || undefined,
        descripcion: product.descripcion || undefined,
      });

      return {
        success: response.success,
        message: response.message || `✅ Precio actualizado: ${product.nombre} ahora cuesta $${price} (anterior: $${product.precio})`,
        data: response.data
      };
    } catch (error) {
      return {
        success: false,
        message: String(error),
        data: null
      };
    }
  }
};

// ─── VENTAS ───────────────────────────────────────────────────────────────────
export const ventasApi = {
  list: (skip = 0, limit = 100) =>
    apiFetch<Venta[]>(`/ventas/?skip=${skip}&limit=${limit}`),

  get: (id: number) =>
    apiFetch<Venta>(`/ventas/${id}`),

  create: (payload: VentaCreate) =>
    apiFetch<Venta>('/ventas/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

// ─── COMPRAS ──────────────────────────────────────────────────────────────────
export const comprasApi = {
  list: (skip = 0, limit = 100) =>
    apiFetch<Compra[]>(`/compras/?skip=${skip}&limit=${limit}`),

  get: (id: number) =>
    apiFetch<Compra>(`/compras/${id}`),

  create: (payload: CompraCreate) =>
    apiFetch<Compra>('/compras/', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

// ─── AI → ERP dispatcher (VERSIÓN CORREGIDA - RESUELVE NOMBRES A IDS) ─────────
export async function dispatchAiCommand(aiJson: Record<string, any>): Promise<{
  endpoint: string;
  method: string;
  payload: object;
  response: APIResponse<unknown>;
}> {
  const route: string = aiJson.route ?? '';

  switch (route) {
    // ── Añadir producto (con verificación de duplicado) ────────────────────────
    case 'add_product':
    case 'create_product': {
      const productName = aiJson.name ?? aiJson.nombre ?? 'Producto sin nombre';
      const payload: ProductoCreate = {
        nombre: productName,
        precio: aiJson.price ?? aiJson.precio ?? 1,
        stock: aiJson.quantity ?? aiJson.stock ?? 0,
        categoria: aiJson.category ?? aiJson.categoria ?? 'General',
        descripcion: aiJson.description ?? `Agregado por IA`,
      };

      // Verificar si ya existe
      const existing = await inventarioApi.searchByName(productName);
      if (existing.success && existing.data) {
        const product = existing.data;
        return {
          endpoint: '/inventario/',
          method: 'POST',
          payload,
          response: {
            success: false,
            message: `⚠️ EL PRODUCTO "${productName}" YA EXISTE (ID: ${product.id}, Stock: ${product.stock}). Usa "añadir stock" en su lugar.`,
            data: product
          }
        };
      }

      const response = await inventarioApi.create(payload);
      return { endpoint: '/inventario/', method: 'POST', payload, response };
    }
    // Dentro de dispatchAiCommand, añadir:

    case 'rename_product': {
      const oldName = aiJson.old_name ?? aiJson.nombre_viejo;
      const newName = aiJson.new_name ?? aiJson.nombre_nuevo;

      if (!oldName || !newName) {
        throw new Error('Se requiere old_name y new_name para renombrar producto');
      }

      // Buscar producto por nombre viejo
      const searchResult = await inventarioApi.searchByName(oldName);
      if (!searchResult.success || !searchResult.data) {
        return {
          endpoint: '/inventario/search',
          method: 'GET',
          payload: { name: oldName },
          response: {
            success: false,
            message: `❌ Producto "${oldName}" no encontrado`,
            data: null
          }
        };
      }

      const product = searchResult.data;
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
    // ── Añadir stock (resuelve nombre a ID) ────────────────────────────────────
    case 'add_stock': {
      const productName = aiJson.name ?? aiJson.nombre ?? aiJson.product_name;
      const quantity = aiJson.quantity ?? aiJson.cantidad ?? 0;

      if (!productName) {
        throw new Error('Se requiere el nombre del producto para añadir stock');
      }

      const searchResult = await inventarioApi.searchByName(productName);
      if (!searchResult.success || !searchResult.data) {
        return {
          endpoint: '/inventario/search',
          method: 'GET',
          payload: { name: productName },
          response: {
            success: false,
            message: `❌ Producto "${productName}" no encontrado. ¿Deseas crearlo con "crear producto ${productName}"?`,
            data: null
          }
        };
      }

      const product = searchResult.data;
      const response = await inventarioApi.addStock(product.id, quantity);
      return { endpoint: `/inventario/${product.id}/stock`, method: 'PUT', payload: { quantity }, response };
    }

    // ── Actualizar producto (resuelve nombre a ID) ─────────────────────────────
    case 'update_product': {
      const productName = aiJson.name ?? aiJson.nombre;
      const newPrice = aiJson.price ?? aiJson.precio;

      if (!productName) {
        throw new Error('Se requiere el nombre del producto para actualizar');
      }

      const searchResult = await inventarioApi.searchByName(productName);
      if (!searchResult.success || !searchResult.data) {
        return {
          endpoint: '/inventario/search',
          method: 'GET',
          payload: { name: productName },
          response: {
            success: false,
            message: `❌ Producto "${productName}" no encontrado`,
            data: null
          }
        };
      }

      const product = searchResult.data;
      const response = await inventarioApi.updatePrice(product.id, newPrice);
      return { endpoint: `/inventario/${product.id}/price`, method: 'PUT', payload: { price: newPrice }, response };
    }

    // ── Crear cliente (con verificación de duplicado) ──────────────────────────
    case 'create_customer':
    case 'add_client': {
      const rawName: string = aiJson.name ?? aiJson.nombre ?? 'Cliente';
      const payload: ClienteCreate = {
        nombre: rawName,
        email: aiJson.email ?? `${rawName.toLowerCase().replace(/\s+/g, '.')}@erp.local`,
        telefono: aiJson.phone ?? aiJson.telefono ?? '00000000',
        direccion: aiJson.address ?? aiJson.direccion ?? 'Pendiente',
      };

      // Verificar si ya existe
      const existing = await clientesApi.searchByName(rawName);
      if (existing.success && existing.data) {
        return {
          endpoint: '/clientes/',
          method: 'POST',
          payload,
          response: {
            success: false,
            message: `⚠️ El cliente "${rawName}" YA EXISTE (ID: ${existing.data.id})`,
            data: existing.data
          }
        };
      }

      const response = await clientesApi.create(payload);
      return { endpoint: '/clientes/', method: 'POST', payload, response };
    }

    // ── Venta (resuelve nombres de cliente y producto a IDs) ───────────────────
    // src/services/erpApi.ts - Actualizar create_sale y create_purchase

    case 'create_sale': {
      const customerName = aiJson.customer_name ?? aiJson.cliente_nombre;
      const products = aiJson.products ?? aiJson.productos ?? [];
      const singleProduct = aiJson.product_name;
      const singleQuantity = aiJson.quantity ?? aiJson.cantidad ?? 1;

      // Construir array de productos
      let productosArray: { name: string; quantity: number }[] = [];

      if (products.length > 0) {
        // Usar array de productos
        productosArray = products.map((p: any) => ({
          name: p.name ?? p.product_name ?? p.nombre,
          quantity: p.quantity ?? p.cantidad ?? 1
        }));
      } else if (singleProduct) {
        // Producto único (formato antiguo)
        productosArray = [{ name: singleProduct, quantity: singleQuantity }];
      } else {
        throw new Error('No se especificaron productos para la venta');
      }

      // Resolver cliente
      let clienteId = aiJson.cliente_id;
      if (!clienteId && customerName) {
        const clientResult = await clientesApi.searchByName(customerName);
        if (!clientResult.success || !clientResult.data) {
          return {
            endpoint: '/clientes/search',
            method: 'GET',
            payload: { name: customerName },
            response: {
              success: false,
              message: `❌ Cliente "${customerName}" no encontrado. Créalo primero con "crear cliente ${customerName}"`,
              data: null
            }
          };
        }
        clienteId = clientResult.data.id;
      }

      // Resolver cada producto
      const resolvedProducts = [];
      for (const item of productosArray) {
        const productResult = await inventarioApi.searchByName(item.name);
        if (!productResult.success || !productResult.data) {
          return {
            endpoint: '/inventario/search',
            method: 'GET',
            payload: { name: item.name },
            response: {
              success: false,
              message: `❌ Producto "${item.name}" no encontrado. Créalo primero.`,
              data: null
            }
          };
        }

        // Verificar stock
        if (productResult.data.stock < item.quantity) {
          return {
            endpoint: '/inventario/stock',
            method: 'GET',
            payload: { productId: productResult.data.id, requested: item.quantity },
            response: {
              success: false,
              message: `❌ Stock insuficiente para "${item.name}". Disponible: ${productResult.data.stock}, Solicitado: ${item.quantity}`,
              data: productResult.data
            }
          };
        }

        resolvedProducts.push({
          producto_id: productResult.data.id,
          cantidad: item.quantity
        });
      }

      const payload: VentaCreate = {
        cliente_id: clienteId,
        productos: resolvedProducts
      };
      const response = await ventasApi.create(payload);
      return { endpoint: '/ventas/', method: 'POST', payload, response };
    }

    case 'create_purchase': {
      const supplier = aiJson.supplier ?? aiJson.proveedor;
      const products = aiJson.products ?? aiJson.productos ?? [];
      const singleProduct = aiJson.product_name;
      const singleQuantity = aiJson.quantity ?? 1;
      const singlePrice = aiJson.price ?? aiJson.precio_unitario ?? 1;

      // Construir array de productos
      let productosArray: { name: string; quantity: number; price: number }[] = [];

      if (products.length > 0) {
        productosArray = products.map((p: any) => ({
          name: p.name ?? p.product_name,
          quantity: p.quantity ?? p.cantidad ?? 1,
          price: p.price ?? p.precio_unitario ?? 1
        }));
      } else if (singleProduct) {
        productosArray = [{ name: singleProduct, quantity: singleQuantity, price: singlePrice }];
      } else {
        throw new Error('No se especificaron productos para la compra');
      }

      // Resolver cada producto
      const resolvedProducts = [];
      for (const item of productosArray) {
        let productoId = item.producto_id;

        // Buscar por nombre si no hay ID
        if (!productoId) {
          const productResult = await inventarioApi.searchByName(item.name);
          if (!productResult.success || !productResult.data) {
            // Si no existe, crear el producto automáticamente
            const newProduct = await inventarioApi.create({
              nombre: item.name,
              precio: item.price,
              stock: 0,
              categoria: 'General',
              descripcion: `Creado automáticamente por compra`
            });

            if (newProduct.success && newProduct.data) {
              productoId = newProduct.data.id;
            } else {
              return {
                endpoint: '/inventario/search',
                method: 'GET',
                payload: { name: item.name },
                response: {
                  success: false,
                  message: `❌ No se pudo crear el producto "${item.name}" para la compra`,
                  data: null
                }
              };
            }
          } else {
            productoId = productResult.data.id;
          }
        }

        resolvedProducts.push({
          producto_id: productoId,
          cantidad: item.quantity,
          precio_unitario: item.price
        });
      }

      const payload: CompraCreate = {
        proveedor: supplier || 'Proveedor IA',
        productos: resolvedProducts
      };
      const response = await comprasApi.create(payload);
      return { endpoint: '/compras/', method: 'POST', payload, response };
    }
    default:
      throw new Error(`Ruta no reconocida: "${route}". Rutas válidas: add_product, add_stock, update_product, create_customer, create_sale, create_purchase`);
  }
}