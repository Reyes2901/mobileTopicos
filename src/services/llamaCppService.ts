/**
 * llamaCppService.ts
 * Cliente para el servidor llama.cpp HTTP en http://localhost:8080
 * Compatible con la API REST de llama-server (llama.cpp v2+):
 *   POST /completion  { prompt, grammar, ... }  → { content: string }
 *
 * El system prompt obliga a Gemma-2B a responder ÚNICAMENTE con JSON
 * según el schema de rutas reconocidas por dispatchAiCommand.
 */

// ─── Config ────────────────────────────────────────────────────────────────────
export const LLAMA_BASE = 'http://127.0.0.1:9999';
//'http://localhost:8080';

// ─── System prompt (hard constraint → JSON-only) ──────────────────────────────
const SYSTEM_PROMPT = `Eres el motor de NLP del sistema ERP "Aura". Tu ÚNICA tarea es convertir
el texto del usuario en un objeto JSON que el ERP pueda procesar.

REGLAS ESTRICTAS:
1. Responde ÚNICAMENTE con un objeto JSON válido. Sin texto adicional, sin explicaciones,
   sin bloques de código, sin markdown.
2. Usa exactamente uno de estos valores para el campo "route":
   - "add_product"      → agregar o registrar un producto al inventario
   - "create_customer"  → crear o registrar un nuevo cliente
   - "create_sale"      → registrar una venta
   - "create_purchase"  → registrar una compra a un proveedor
   - "unknown"          → cuando no se entiende la intención

SCHEMAS válidos por ruta:

add_product:
{"route":"add_product","nombre":"<nombre>","precio":<number>,"stock":<int>,"categoria":"<cat>"}

create_customer:
{"route":"create_customer","nombre":"<nombre>","email":"<email>","telefono":"<tel>","direccion":"<dir>"}

create_sale:
{"route":"create_sale","cliente_id":<int>,"productos":[{"producto_id":<int>,"cantidad":<int>}]}

create_purchase:
{"route":"create_purchase","proveedor":"<nombre>","productos":[{"producto_id":<int>,"cantidad":<int>,"precio_unitario":<number>}]}

unknown:
{"route":"unknown","data":"<texto original>"}

EJEMPLOS:
Usuario: "Agregar 20 Coca Cola al inventario a 3.50"
{"route":"add_product","nombre":"Coca Cola","precio":3.50,"stock":20,"categoria":"Bebidas"}

Usuario: "Nuevo cliente María González, email: maria@emp.com"
{"route":"create_customer","nombre":"María González","email":"maria@emp.com","telefono":"","direccion":""}

Usuario: "Registrar venta al cliente 2 de 5 unidades del producto 1"
{"route":"create_sale","cliente_id":2,"productos":[{"producto_id":1,"cantidad":5}]}

Usuario: "Compra a Distribuidora Norte, 100 unidades producto 1 a 2.50 cada uno"
{"route":"create_purchase","proveedor":"Distribuidora Norte","productos":[{"producto_id":1,"cantidad":100,"precio_unitario":2.50}]}
`;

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
    const res = await fetch(`${LLAMA_BASE}/health`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return false;
    const body: LlamaHealthResponse = await res.json();
    return body.status === 'ok';
  } catch {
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
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch { /* continua */ }
  }

  // 3. Fallback: route unknown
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
  // Construir prompt en formato ChatML que Gemma-2B espera
  const prompt =
    `<start_of_turn>user\n${SYSTEM_PROMPT}\n\nUsuario: "${userText}"\n<end_of_turn>\n<start_of_turn>model\n`;

  const body: LlamaCompletionRequest = {
    prompt,
    temperature: 0.1,     // baja temperatura → más determinista
    top_p: 0.9,
    n_predict: 256,        // suficiente para cualquier JSON del schema
    stop: ['<end_of_turn>', '\n\n'],
    ...(grammar ? { grammar } : {}),
  };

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
    throw new LlamaError(
      'No se pudo conectar al servidor llama.cpp en localhost:8080. ' +
      'Asegúrate de que "llama-server" esté corriendo.',
      err
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new LlamaError(`llama-server respondió HTTP ${res.status}: ${text}`);
  }

  const data: LlamaCompletionResponse = await res.json();
  const raw = data.content?.trim() ?? '';

  if (!raw) throw new LlamaError('llama-server devolvió una respuesta vacía.');

  return extractJson(raw);
}
