export type ErpIntentType =
  | "crear_cliente"
  | "buscar_cliente"
  | "actualizar_cliente"
  | "eliminar_cliente"
  | "crear_producto"
  | "buscar_inventario"
  | "actualizar_stock"
  | "eliminar_producto"
  | "registrar_venta"
  | "consultar_venta"
  | "registrar_compra"
  | "consultar_compra"
  | "desconocido";

export interface ErpOrder {
  prioridad: number;
  tipo: ErpIntentType;
  parametros: Record<string, unknown>;
  promptOriginal: string;
  estado: "pendiente" | "procesando" | "completado" | "error";
  resultado?: unknown;
  error?: string;
}

export interface ParsedOrders {
  ordenes: ErpOrder[];
  rawInput: string;
}

export interface DispatchInfo {
  endpoint: string;
  method: string;
  payload: object;
  aiJson: Record<string, unknown>;
}

export interface ToolCall {
  tool: ErpIntentType;
  params: Record<string, unknown>;
  result?: unknown;
  error?: string;
  dispatchInfo?: DispatchInfo;
}

export interface ToolExecutionContext {
  rawInput: string;
  steps: ToolCall[];
  finalMessage: string;
  success: boolean;
}

export const ERP_ENDPOINT_MAP: Record<
  ErpIntentType,
  { method: "GET" | "POST" | "PUT" | "DELETE"; path: string }
> = {
  crear_cliente: { method: "POST", path: "/api/clientes/" },
  buscar_cliente: { method: "GET", path: "/api/clientes/" },
  actualizar_cliente: { method: "PUT", path: "/api/clientes/{id}" },
  eliminar_cliente: { method: "DELETE", path: "/api/clientes/{id}" },
  crear_producto: { method: "POST", path: "/api/inventario/" },
  buscar_inventario: { method: "GET", path: "/api/inventario/" },
  actualizar_stock: { method: "PUT", path: "/api/inventario/{id}" },
  eliminar_producto: { method: "DELETE", path: "/api/inventario/{id}" },
  registrar_venta: { method: "POST", path: "/api/ventas/" },
  consultar_venta: { method: "GET", path: "/api/ventas/" },
  registrar_compra: { method: "POST", path: "/api/compras/" },
  consultar_compra: { method: "GET", path: "/api/compras/" },
  desconocido: { method: "GET", path: "/" },
};
