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

// Normalizar string: minúsculas, sin tildes, sin plurales (solo si termina en 's')
export function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar tildes
    .replace(/s$/, ''); // quitar 's' final (plural)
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
      const normalizedInput = normalize(nombre);
      const response = await clientesApi.list(0, 100, normalizedInput);
      if (response.success && response.data) {
        const clientes = response.data as Cliente[];
        const exactMatch = clientes.find(
          c => normalize(c.nombre) === normalizedInput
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
      const normalizedInput = normalize(nombre);
      const response = await inventarioApi.list(0, 100, normalizedInput);
      if (response.success && response.data) {
        const productos = response.data as Producto[];
        const exactMatch = productos.find(
          p => normalize(p.nombre) === normalizedInput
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