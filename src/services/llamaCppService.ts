/**
 * llamaCppService.ts
 * Cliente para el servidor llama.cpp HTTP en http://127.0.0.1:9999
 * Compatible con la API REST de llama-server (llama.cpp v2+):
 *   POST /completion  { prompt, grammar, ... }  → { content: string }
 *
 * El system prompt obliga a Qwen a responder ÚNICAMENTE con JSON
 * según el schema de rutas reconocidas por dispatchAiCommand.
 */

import { Capacitor } from '@capacitor/core';

// ─── Config ────────────────────────────────────────────────────────────────────
const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
export const LLAMA_BASE = isAndroid ? 'http://127.0.0.1:9999' : 'http://localhost:9999';

console.log(`[llama] Plataforma: ${isAndroid ? 'Android' : 'Web'}, URL: ${LLAMA_BASE}`);

// ─── System prompt (actualizado con todas las rutas) ──────────────────────────
const SYSTEM_PROMPT = `Eres un asistente ERP. Convierte solicitudes a JSON.

REGLAS:
- Usa "products" como ARRAY para múltiples productos en ventas, compras y add_stock
- Usa "customer_name" para identificar al cliente
- Usa "supplier" para identificar al proveedor

RUTAS DISPONIBLES:

1. add_product - Crear productos
   {"route":"add_product","products":[{"name":"X","price":N,"stock":N,"category":"X"}]}

2. create_sale - Vender productos
   {"route":"create_sale","customer_name":"X","products":[{"name":"X","quantity":N}]}

3. create_customer - Crear cliente
   {"route":"create_customer","name":"X","email":"X","phone":"X"}

4. create_purchase - Comprar productos
   {"route":"create_purchase","supplier":"X","products":[{"name":"X","quantity":N,"price":N}]}

5. add_stock - Añadir stock
   {"route":"add_stock","products":[{"name":"X","quantity":N}]}

6. update_product - Actualizar precio
   {"route":"update_product","name":"X","price":N}

7. rename_product - Renombrar producto
   {"route":"rename_product","old_name":"X","new_name":"X"}

8. update_customer - Actualizar cliente
   {"route":"update_customer","name":"X","new_name":"X","phone":"X","email":"X"}

9. delete_product - Eliminar producto
   {"route":"delete_product","name":"X"}

10. delete_customer - Eliminar cliente
    {"route":"delete_customer","name":"X"}

11. list_products - Listar productos
    {"route":"list_products"}

12. search_product - Buscar producto
    {"route":"search_product","query":"X"}

13. list_customers - Listar clientes
    {"route":"list_customers"}

14. search_customer - Buscar cliente
    {"route":"search_customer","query":"X"}

EJEMPLOS:

"Vende 2 coca colas, 4 sprint y 1 Fanta a Pedro"
{"route":"create_sale","customer_name":"Pedro","products":[{"name":"coca cola","quantity":2},{"name":"sprint","quantity":4},{"name":"fanta","quantity":1}]}

"Agregar 20 coca colas precio 10 stock 50, 30 pepsi precio 12 stock 60"
{"route":"add_product","products":[{"name":"coca cola","price":10,"stock":50},{"name":"pepsi","price":12,"stock":60}]}

"Compra 30 Samsung S7 precio 1500 por Samsung inc"
{"route":"create_purchase","supplier":"Samsung inc","products":[{"name":"Samsung S7","quantity":30,"price":1500}]}

"Añadir stock 50 coca colas y 30 pepsi"
{"route":"add_stock","products":[{"name":"coca cola","quantity":50},{"name":"pepsi","quantity":30}]}

"Busca monitor samsung"
{"route":"search_product","query":"monitor samsung"}

"Elimina el producto Coca Cola"
{"route":"delete_product","name":"Coca Cola"}

RESPONDE SOLO CON JSON.`;

// ─── Types ────────────────────────────────────────────────────────────────────
export interface LlamaCompletionRequest {
  prompt: string;
  temperature?: number;
  top_p?: number;
  n_predict?: number;
  stop?: string[];
  grammar?: string;
}

export interface LlamaCompletionResponse {
  content: string;
  stop: boolean;
  tokens_predicted: number;
  tokens_evaluated: number;
  model?: string;
}

export interface LlamaHealthResponse {
  status: 'ok' | 'loading model' | string;
}

export class LlamaError extends Error {
  constructor(message: string, public readonly cause?: unknown) {
    super(message);
    this.name = 'LlamaError';
  }
}

// ─── Health check ─────────────────────────────────────────────────────────────
export async function llamaHealthCheck(): Promise<boolean> {
  try {
    console.log(`[llama] Health check: ${LLAMA_BASE}/health`);
    const res = await fetch(`${LLAMA_BASE}/health`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return false;
    const body: LlamaHealthResponse = await res.json();
    const isOk = body.status === 'ok';
    console.log(`[llama] Health check result: ${isOk ? 'OK' : 'FAIL'}`, body);
    return isOk;
  } catch (err) {
    console.error('[llama] Health check error:', err);
    return false;
  }
}

// ─── JSON extraction (robust) ─────────────────────────────────────────────────
function extractJson(raw: string): Record<string, any> {
  const trimmed = raw.trim();

  // 1. Intentar parse directo
  try {
    return JSON.parse(trimmed);
  } catch { /* continua */ }

  // 2. Extraer múltiples JSONs y combinarlos
  const jsonObjects: any[] = [];
  const regex = /\{[^{}]*"route"[^{}]*\}/g;
  let match;

  while ((match = regex.exec(trimmed)) !== null) {
    try {
      const obj = JSON.parse(match[0]);
      jsonObjects.push(obj);
    } catch (e) { /* ignora */ }
  }

  if (jsonObjects.length > 1) {
    const hasSales = jsonObjects.every(obj => obj.route === 'create_sale');
    if (hasSales) {
      const customerName = jsonObjects[0].customer_name;
      const products = jsonObjects.map(obj => ({
        name: obj.product_name,
        quantity: obj.quantity
      }));
      return {
        route: 'create_sale',
        customer_name: customerName,
        products: products
      };
    }
    return jsonObjects[0];
  }

  // 3. Buscar cualquier objeto JSON
  const singleMatch = trimmed.match(/\{[\s\S]*\}/);
  if (singleMatch) {
    try {
      return JSON.parse(singleMatch[0]);
    } catch { /* continua */ }
  }

  // 4. Fallback
  console.warn('[llama] No se pudo extraer JSON de:', raw.substring(0, 200));
  return { route: 'unknown', data: raw };
}

// ─── Main inference call ──────────────────────────────────────────────────────
export async function llamaInfer(
  userText: string,
  grammar?: string,
  signal?: AbortSignal
): Promise<Record<string, any>> {
  const prompt = `<|im_start|>system\n${SYSTEM_PROMPT}\n<|im_end|>\n<|im_start|>user\n${userText}\n<|im_end|>\n<|im_start|>assistant\n`;

  const body: LlamaCompletionRequest = {
    prompt,
    temperature: 0.1,
    top_p: 0.9,
    n_predict: 256,
    stop: ['<|im_end|>', '\n\n', '</s>'],
  };

  console.log(`[llama] Enviando prompt a ${LLAMA_BASE}/completion`);

  let res: Response;
  try {
    res = await fetch(`${LLAMA_BASE}/completion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    console.error('[llama] Error de conexión:', err);
    throw new LlamaError(
      `No se pudo conectar al servidor llama.cpp en ${LLAMA_BASE}.`,
      err
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    console.error(`[llama] HTTP ${res.status}: ${text}`);
    throw new LlamaError(`llama-server respondió HTTP ${res.status}: ${text}`);
  }

  const data: LlamaCompletionResponse = await res.json();
  const raw = data.content?.trim() ?? '';

  if (!raw) throw new LlamaError('llama-server devolvió una respuesta vacía.');

  console.log(`[llama] Respuesta recibida (${raw.length} caracteres):`, raw.substring(0, 200));

  return extractJson(raw);
}