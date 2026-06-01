/**
 * llamaCppService.ts
 * Cliente para el servidor llama.cpp HTTP en http://127.0.0.1:9999
 * Compatible con la API REST de llama-server (llama.cpp v2+):
 *   POST /completion  { prompt, grammar, ... }  → { content: string }
 *
 * El system prompt obliga a Gemma-2B/Qwen a responder ÚNICAMENTE con JSON
 * según el schema de rutas reconocidas por dispatchAiCommand.
 */

import { Capacitor } from '@capacitor/core';

// ─── Config ────────────────────────────────────────────────────────────────────
// Detectar plataforma para usar la URL correcta
const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

// En Android, el servidor llama-server corre en el mismo dispositivo en 127.0.0.1
// En web/localhost, usar localhost
export const LLAMA_BASE = isAndroid ? 'http://127.0.0.1:9999' : 'http://localhost:9999';

console.log(`[llama] Plataforma: ${isAndroid ? 'Android' : 'Web'}, URL: ${LLAMA_BASE}`);

// ─── System prompt (hard constraint → JSON-only) ──────────────────────────────
const SYSTEM_PROMPT = `Eres el motor de NLP del sistema ERP "Aura". Tu ÚNICA tarea es convertir
el texto del usuario en un objeto JSON que el ERP pueda procesar.

REGLAS ESTRICTAS:
1. Responde ÚNICAMENTE con un objeto JSON válido. Sin texto adicional, sin explicaciones,
   sin bloques de código, sin markdown.
2. Usa exactamente uno de estos valores para el campo "route":
   - "add_product"      → crear nuevo producto
   - "create_sale"      → registrar venta (múltiples productos)
   - "create_customer"  → crear cliente
   - "add_stock"        → añadir stock a producto existente
   - "update_product"   → cambiar precio de producto
   - "rename_product"   → cambiar NOMBRE de producto
   - "create_purchase"  → registrar compra
   - "unknown"          → cuando no se entiende la intención

SCHEMAS válidos por ruta:

add_product:
{"route":"add_product","name":"<nombre>","price":<number>,"stock":<int>,"category":"<cat>"}

create_customer:
{"route":"create_customer","name":"<nombre>","email":"<email>","phone":"<tel>","address":"<dir>"}

create_sale:
{"route":"create_sale","customer_name":"<nombre>","product_name":"<nombre>","quantity":<int>}

create_purchase:
{"route":"create_purchase","supplier":"<nombre>","product_name":"<nombre>","quantity":<int>,"price":<number>}

add_stock:
{"route":"add_stock","name":"<nombre>","quantity":<int>}

update_product:
{"route":"update_product","name":"<nombre>","price":<number>}

unknown:
{"route":"unknown","data":"<texto original>"}

EJEMPLOS:

Usuario: "editar Coca Cola a Cocacola 2L precio 15"
{"route":"rename_product","old_name":"Coca Cola","new_name":"Cocacola 2L"}

Usuario: "cambiar nombre de Samsung a Samsung Galaxy S22"
{"route":"rename_product","old_name":"Samsung","new_name":"Samsung Galaxy S22"}

Usuario: "renombrar producto Manzana a Apple"
{"route":"rename_product","old_name":"Manzana","new_name":"Apple"}

Usuario: "vende 3 coca colas a juan"
{"route":"create_sale","customer_name":"juan","products":[{"name":"coca cola","quantity":3}]}

Usuario: "vende 3 cocas, 2 fantas y 1 pepsi a karla"
{"route":"create_sale","customer_name":"karla","products":[{"name":"coca","quantity":3},{"name":"fanta","quantity":2},{"name":"pepsi","quantity":1}]}

RESPONDE SOLO CON JSON, NADA MÁS.`;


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

// ─── Error class ──────────────────────────────────────────────────────────────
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
      signal: AbortSignal.timeout(3000),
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
  // 1. Intentar parse directo
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch { /* continua */ }

  // 2. Extraer primer bloque JSON del texto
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
    // Combinar múltiples ventas en una sola con array de productos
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

    // Si no son todas ventas, devolver la primera
    return jsonObjects[0];
  }

  // Buscar cualquier objeto JSON
  const singleMatch = trimmed.match(/\{[\s\S]*\}/);
  if (singleMatch) {
    try {
      return JSON.parse(singleMatch[0]);
    } catch { /* continua */ }
  }

  // 3. Fallback: route unknown
  console.warn('[llama] No se pudo extraer JSON de:', raw.substring(0, 200));
  return { route: 'unknown', data: raw };
}

// ─── Main inference call ──────────────────────────────────────────────────────
/**
 * Envía el texto del usuario al servidor llama.cpp y devuelve el JSON
 * estructurado para el dispatcher del ERP.
 *
 * @param userText  Texto en lenguaje natural del usuario
 * @param grammar   Contenido GBNF opcional (cargado desde /erp_grammar.gbnf)
 * @param signal    AbortSignal para cancelación
 */
export async function llamaInfer(
  userText: string,
  grammar?: string,
  signal?: AbortSignal
): Promise<Record<string, any>> {
  // Construir prompt para Qwen/Gemma
  const prompt = `<|im_start|>system\n${SYSTEM_PROMPT}\n<|im_end|>\n<|im_start|>user\n${userText}\n<|im_end|>\n<|im_start|>assistant\n`;

  const body: LlamaCompletionRequest = {
    prompt,
    temperature: 0.1,
    top_p: 0.9,
    n_predict: 256,
    stop: ['<|im_end|>', '\n\n', '</s>'],
    ...(grammar ? { grammar } : {}),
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
      `No se pudo conectar al servidor llama.cpp en ${LLAMA_BASE}. ` +
      'Asegúrate de que el servicio LlamaService esté corriendo en el dispositivo.',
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