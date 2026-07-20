import { ErpOrder, ParsedOrders } from "./erpIntents";

// ─── PROMPT PARA MÚLTIPLES ÓRDENES ──────────────────────────────────
const SYSTEM_PROMPT = `
Eres un asistente ERP. Convierte la orden del usuario en una lista de acciones.

RESPONDE CON UN JSON que contenga un array "ordenes".
Cada orden tiene: "route", y los parámetros necesarios.

Rutas válidas:
- add_stock: { "route":"add_stock", "nombre":"Producto", "cantidad":20 }
- add_product: { "route":"add_product", "nombre":"Producto", "precio":10, "stock":100 }
- create_sale: { "route":"create_sale", "cliente_nombre":"Cliente", "productos":[{"nombre":"Producto","cantidad":5}] }
- create_purchase: { "route":"create_purchase", "proveedor":"Proveedor", "productos":[{"nombre":"Producto","cantidad":10,"precio_unitario":15}] }
- create_customer: { "route":"create_customer", "nombre":"Cliente" }

EJEMPLOS:

Usuario: "Agrega 20 Sprint al inventario"
→ {"ordenes":[{"route":"add_stock","nombre":"Sprint","cantidad":20}]}

Usuario: "Vende 5 Coca cola a Reyes y 10 Sprint a Karla, además agrega Papaya Verde al inventario precio 10 stock 100"
→ {
  "ordenes": [
    {"route":"create_sale","cliente_nombre":"Reyes","productos":[{"nombre":"Coca cola","cantidad":5}]},
    {"route":"create_sale","cliente_nombre":"Karla","productos":[{"nombre":"Sprint","cantidad":10}]},
    {"route":"add_product","nombre":"Papaya Verde","precio":10,"stock":100}
  ]
}

SOLO JSON. SIN TEXTO.
`;

// ─── GRAMMAR: permite array de objetos ────────────────────────────────
const GRAMMAR = `
root ::= "{" ws "\\"ordenes\\"" ws ":" ws "[" ws (object ( "," ws object )* )? ws "]" ws "}"
object ::= "{" ws ( pair ( "," ws pair )* )? ws "}"
pair ::= string ws ":" ws value
value ::= string | number | object | array
array ::= "[" ws ( value ( "," ws value )* )? ws "]"
string ::= "\\"" ( [^"\\\\"] | "\\\\" . )* "\\""
number ::= ("-"? [0-9]+ ("." [0-9]+)?) | ("-"? [0-9]+)
ws ::= [ \\t\\n]*
`;

function extractModelText(modelData: unknown): string {
  if (!modelData || typeof modelData !== "object") return "";
  const data = modelData as Record<string, unknown>;
  if (typeof data.content === "string") return data.content;
  const choices = data.choices;
  if (Array.isArray(choices) && choices.length > 0) {
    const first = choices[0] as any;
    if (typeof first?.text === "string") return first.text;
    if (typeof first?.message?.content === "string") return first.message.content;
  }
  return "";
}

function parseModelResponse(rawText: string): ErpOrder[] {
  console.log("📥 [Parser] Raw:", rawText);
  const cleaned = rawText.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || start >= end) {
    console.error("❌ No se encontró JSON.");
    return [];
  }
  const jsonStr = cleaned.slice(start, end + 1);
  console.log("📥 [Parser] JSON:", jsonStr);

  try {
    const parsed = JSON.parse(jsonStr);
    // Si tiene "ordenes", usarlo
    if (Array.isArray(parsed.ordenes)) {
      return parsed.ordenes.map((o: any) => ({
        prioridad: 1,
        tipo: o.route || o.tipo,
        parametros: o,
        promptOriginal: o.route || "",
        estado: "pendiente"
      }));
    }
    // Si es un objeto suelto, envolverlo
    if (parsed.route) {
      return [{
        prioridad: 1,
        tipo: parsed.route,
        parametros: parsed,
        promptOriginal: parsed.route,
        estado: "pendiente"
      }];
    }
    console.warn("⚠️ JSON sin 'ordenes' ni 'route':", parsed);
    return [];
  } catch (e) {
    console.error("❌ Error parseando:", e);
    return [];
  }
}

export async function parseOrders(
  userInput: string,
  modelEndpoint: string
): Promise<ParsedOrders> {
  console.log("🚀 [Parser] Enviando:", userInput);

  try {
    const prompt = `<|im_start|>system\n${SYSTEM_PROMPT}\n<|im_end|>\n<|im_start|>user\n${userInput}\n<|im_end|>\n<|im_start|>assistant\n`;

    const response = await fetch(modelEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        max_tokens: 600,
        temperature: 0.0,
        grammar: GRAMMAR,
        stop: ["<|im_end|>", "\n\n"],
        stream: false,
        cache_prompt: false,
      }),
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const modelData = await response.json();
    const rawText = extractModelText(modelData);
    const ordenes = parseModelResponse(rawText);

    console.log(`📦 [Parser] ${ordenes.length} órdenes generadas.`);
    return { ordenes, rawInput: userInput };
  } catch (error) {
    console.error("❌ [Parser] Error:", error);
    return { ordenes: [], rawInput: userInput };
  }
}