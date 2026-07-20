import { ErpIntentType, ErpOrder, ToolCall, ToolExecutionContext } from "./erpIntents";
import { dispatchAiCommand } from "../services/erpDispatcher";

// ─── Mapping: ErpIntentType → route (sin transformar parámetros) ────────────
function buildAiJson(intent: string, params: Record<string, unknown>): Record<string, unknown> {
  const routeMap: Record<string, string> = {
    "add_stock": "add_stock",
    "add_product": "add_product",
    "create_sale": "create_sale",
    "create_purchase": "create_purchase",
    "create_customer": "create_customer",
    "search_product": "search_product",
    "search_customer": "search_customer",
    "delete_customer": "delete_customer",
    "update_customer": "update_customer",
    "delete_product": "delete_product",
    "update_product": "update_product",
    "update_stock": "update_stock",
    "consultar_compra": "consultar_compra",
    "consultar_venta": "consultar_venta",
    "add_customer": "add_customer",
    "rename_product": "rename_product",
    "rename_customer": "rename_customer",
    "consultar_inventario": "consultar_inventario",
    "consultar_cliente": "consultar_cliente",
    "consultar_producto": "consultar_producto",
    "consultar_customer": "consultar_customer",
    "consultar_sale": "consultar_sale",
    "consultar_purchase": "consultar_purchase",

    // ... etc
  };
  const route = routeMap[intent] || intent;
  return { route, ...params };
}

// ─── OrderQueue (igual que antes) ──────────────────────────────────────────
export class OrderQueue {
  private queue: ErpOrder[] = [];
  constructor(orders: ErpOrder[]) {
    this.queue = [...orders].sort((a, b) => a.prioridad - b.prioridad);
  }
  getOrders(): ErpOrder[] { return this.queue; }
  enqueue(order: ErpOrder) {
    this.queue.push(order);
    this.queue.sort((a, b) => a.prioridad - b.prioridad);
  }
  dequeue(): ErpOrder | undefined { return this.queue.shift(); }
  peek(): ErpOrder | undefined { return this.queue[0]; }
  isEmpty(): boolean { return this.queue.length === 0; }
}

// ─── Ejecutor ──────────────────────────────────────────────────────────────
export async function executeQueue(
  queue: OrderQueue,
  options: {
    erpBaseUrl: string;
    onStep?: (step: ToolCall) => void;
  }
): Promise<ToolExecutionContext> {
  const steps: ToolCall[] = [];

  while (!queue.isEmpty()) {
    const order = queue.dequeue()!;
    order.estado = "procesando";

    const params = { ...order.parametros };
    const aiJson = buildAiJson(order.tipo, params);
    console.log(`[erpExecutor] Enviando JSON al ERP:`, JSON.stringify(aiJson, null, 2));

    const stepCall: ToolCall = {
      tool: order.tipo,
      params: params,
    };
    steps.push(stepCall);
    options.onStep?.(stepCall);

    try {
      // dispatchAiCommand debe aceptar el JSON tal cual (con campos del Swagger)
      const { endpoint, method, payload, response } = await dispatchAiCommand(aiJson);

      stepCall.dispatchInfo = { endpoint, method, payload, aiJson };

      if (response.success) {
        order.estado = "completado";
        order.resultado = response.data;
        stepCall.result = response.data;
      } else {
        order.estado = "error";
        order.error = response.message;
        stepCall.error = response.message;
        console.warn(`⚠️ ERP_EXECUTOR: Falló la orden ${order.tipo}: ${response.message}`);
      }
    } catch (err) {
      order.estado = "error";
      const errMsg = err instanceof Error ? err.message : String(err);
      order.error = errMsg;
      stepCall.error = errMsg;
      console.error(`❌ ERP_EXECUTOR: Error al procesar orden ${order.tipo}:`, err);
    }
  }

  const successCount = steps.filter(s => !s.error).length;
  const failCount = steps.filter(s => s.error).length;
  const finalMessage = `Procesamiento completado. Éxitos: ${successCount}, Errores: ${failCount}.`;

  return {
    rawInput: "",
    steps,
    finalMessage,
    success: failCount === 0,
  };
}