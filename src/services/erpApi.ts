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
//export const API_BASE = import.meta.env.VITE_API_URL || 'https://0yu1n0i0hj.execute-api.us-east-1.amazonaws.com/api';
//(import.meta as any).env?.VITE_API_URL ?? 'http://localhost:8000/api';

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

  // FastAPI devuelve 4xx/5xx con { detail: { success, message, data } }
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
/** GET /health — raíz del servidor (sin prefix /api). Retorna true si el backend responde 200. */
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
  list: (skip = 0, limit = 100) =>
    apiFetch<Cliente[]>(`/clientes/?skip=${skip}&limit=${limit}`),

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
};

// ─── INVENTARIO ───────────────────────────────────────────────────────────────
export const inventarioApi = {
  list: (skip = 0, limit = 100) =>
    apiFetch<Producto[]>(`/inventario/?skip=${skip}&limit=${limit}`),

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

// ─── AI → ERP dispatcher ──────────────────────────────────────────────────────
/**
 * Recibe el JSON generado por la IA y lo enruta al endpoint correcto.
 * Retorna { endpoint, method, payload, response }  para el log de la UI.
 */
export async function dispatchAiCommand(aiJson: Record<string, any>): Promise<{
  endpoint: string;
  method: string;
  payload: object;
  response: APIResponse<unknown>;
}> {
  const route: string = aiJson.route ?? '';

  switch (route) {
    // ── Inventario / productos ────────────────────────────────────────────────
    case 'add_product':
    case 'create_product': {
      const payload: ProductoCreate = {
        nombre: aiJson.name ?? aiJson.nombre ?? 'Producto sin nombre',
        precio: aiJson.precio ?? aiJson.price ?? 1,
        stock: aiJson.quantity ?? aiJson.stock ?? 0,
        categoria: aiJson.categoria ?? 'General',
        descripcion: aiJson.descripcion ?? `Agregado por IA`,
      };
      const response = await inventarioApi.create(payload);
      return { endpoint: '/inventario/', method: 'POST', payload, response };
    }

    // ── Clientes ─────────────────────────────────────────────────────────────
    case 'create_customer':
    case 'add_client': {
      const rawName: string = aiJson.name ?? aiJson.nombre ?? 'Cliente';
      const payload: ClienteCreate = {
        nombre: rawName,
        email: aiJson.email ?? `${rawName.toLowerCase().replace(/\s+/g, '.')}@erp.local`,
        telefono: aiJson.telefono ?? aiJson.phone ?? '00000000',
        direccion: aiJson.direccion ?? aiJson.address ?? 'Pendiente',
      };
      const response = await clientesApi.create(payload);
      return { endpoint: '/clientes/', method: 'POST', payload, response };
    }

    // ── Ventas ────────────────────────────────────────────────────────────────
    case 'create_sale': {
      const payload: VentaCreate = {
        cliente_id: aiJson.cliente_id ?? 1,
        productos: aiJson.productos ?? [
          { producto_id: aiJson.producto_id ?? 1, cantidad: aiJson.quantity ?? aiJson.cantidad ?? 1 },
        ],
      };
      const response = await ventasApi.create(payload);
      return { endpoint: '/ventas/', method: 'POST', payload, response };
    }

    // ── Compras ───────────────────────────────────────────────────────────────
    case 'create_purchase': {
      const payload: CompraCreate = {
        proveedor: aiJson.proveedor ?? aiJson.supplier ?? 'Proveedor genérico',
        productos: aiJson.productos ?? [
          {
            producto_id: aiJson.producto_id ?? 1,
            cantidad: aiJson.quantity ?? aiJson.cantidad ?? 1,
            precio_unitario: aiJson.precio_unitario ?? aiJson.price ?? 1,
          },
        ],
      };
      const response = await comprasApi.create(payload);
      return { endpoint: '/compras/', method: 'POST', payload, response };
    }

    default:
      throw new Error(`Ruta no reconocida: "${route}". Rutas válidas: add_product, create_customer, create_sale, create_purchase`);
  }
}
