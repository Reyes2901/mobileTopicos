import { HfInference } from '@huggingface/inference';

const HF_TOKEN = import.meta.env.VITE_HF_TOKEN || '';
const hf = new HfInference(HF_TOKEN);

export interface AICommand {
    module: 'clientes' | 'inventario' | 'compras' | 'ventas';
    action: 'create' | 'list' | 'get' | 'update' | 'delete';
    data: Record<string, any>;
}

export interface AIResponse {
    command: AICommand;
    confidence: number;
    explanation: string;
}

class AIService {
    // Parser mejorado para comandos de ERP
    private parseCommand(input: string): AIResponse {
        const lower = input.toLowerCase().trim();

        // Extraer la acción principal
        let module: AICommand['module'] = 'inventario';
        let action: AICommand['action'] = 'list';
        const data: Record<string, any> = {};

        // 1. Detectar el módulo
        if (lower.includes('cliente')) {
            module = 'clientes';
        } else if (lower.includes('compra')) {
            module = 'compras';
        } else if (lower.includes('venta')) {
            module = 'ventas';
        } else if (lower.includes('producto') || lower.includes('inventario') || lower.includes('stock')) {
            module = 'inventario';
        }

        // 2. Detectar la acción
        if (lower.includes('crear') || lower.includes('nuevo') || lower.includes('agregar') || lower.includes('registrar')) {
            action = 'create';
        } else if (lower.includes('actualizar') || lower.includes('modificar') || lower.includes('editar') || lower.includes('cambiar')) {
            action = 'update';
        } else if (lower.includes('eliminar') || lower.includes('borrar') || lower.includes('quitar')) {
            action = 'delete';
        } else if (lower.includes('ver') || lower.includes('mostrar') || lower.includes('consultar') || lower.includes('listar') || lower.includes('todos')) {
            action = 'list';
        } else if (lower.includes('buscar')) {
            action = 'get';
        }

        // 3. Extraer datos según el módulo y acción
        if (module === 'inventario' && action === 'create') {
            // Extraer nombre
            const nombreMatch = lower.match(/(?:llamado|nombre|producto)\s+([a-záéíóúñ\s]+?)(?:\s+(?:precio|stock|$))/i);
            if (nombreMatch) data.nombre = nombreMatch[1].trim();

            // Extraer precio
            const precioMatch = lower.match(/(?:precio|valor|costo)\s+(\d+(?:\.\d+)?)/i);
            if (precioMatch) data.precio = parseFloat(precioMatch[1]);

            // Extraer stock
            const stockMatch = lower.match(/(?:stock|cantidad|unidades)\s+(\d+)/i);
            if (stockMatch) data.stock = parseInt(stockMatch[1]);

            // Si no se encontró stock, poner por defecto
            if (!data.stock) data.stock = 0;

            // Categoría por defecto
            if (!data.categoria) data.categoria = 'General';

            // Validación
            if (!data.nombre) {
                // Intentar extraer de forma más flexible
                const afterMatch = lower.match(/crear\s+producto\s+([a-záéíóúñ\s]+?)(?:\s+precio|$)/i);
                if (afterMatch) data.nombre = afterMatch[1].trim();
            }
        }

        if (module === 'clientes' && action === 'create') {
            // Extraer nombre del cliente
            const nombreMatch = lower.match(/(?:cliente|llamado|nombre)\s+([a-záéíóúñ\s]{2,})/i);
            if (nombreMatch) data.nombre = nombreMatch[1].trim();

            // Extraer email
            const emailMatch = lower.match(/email\s+([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i);
            if (emailMatch) data.email = emailMatch[1];
            else data.email = `${(data.nombre || 'cliente').toLowerCase().replace(/\s/g, '')}@ejemplo.com`;

            // Teléfono por defecto
            data.telefono = '00000000';
            data.direccion = 'Por definir';
        }

        if (module === 'ventas' && action === 'create') {
            // Extraer cantidad
            const cantidadMatch = lower.match(/(\d+)\s*(?:unidades?|productos?)/i);
            if (cantidadMatch) data.cantidad = parseInt(cantidadMatch[1]);
            else data.cantidad = 1;

            // Extraer producto
            const productMatch = lower.match(/(?:venta de|producto)\s+(\d+)\s*(?:unidades?)?\s*(?:de|del)?\s*([a-záéíóúñ\s]+)/i);
            if (productMatch) {
                data.producto_nombre = productMatch[2].trim();
            } else {
                // Buscar cualquier palabra después de "de"
                const deMatch = lower.match(/venta\s+de\s+(\d+)?\s*([a-záéíóúñ\s]+)/i);
                if (deMatch) {
                    if (deMatch[1]) data.cantidad = parseInt(deMatch[1]);
                    data.producto_nombre = deMatch[2]?.trim() || 'producto';
                }
            }

            data.cliente_id = 1; // Por defecto, el primer cliente
        }

        // Calcular confianza
        let confidence = 0.7;
        if (action === 'create' && data.nombre) confidence = 0.85;
        if (action === 'list') confidence = 0.95;

        const explanation = `${module.toUpperCase()} - ${action.toUpperCase()}: ${JSON.stringify(data)}`;

        return {
            command: { module, action, data },
            confidence,
            explanation,
        };
    }

    // Procesar lenguaje natural
    async processCommand(input: string): Promise<AIResponse | null> {
        try {
            // Si tenemos token de HuggingFace, usar Gemma
            if (HF_TOKEN && HF_TOKEN !== '') {
                return await this.processWithGemma(input);
            }
            // Si no, usar el parser local
            return this.parseCommand(input);
        } catch (error) {
            console.error('Error procesando comando:', error);
            return this.parseCommand(input);
        }
    }

    // Usar Gemma de HuggingFace
    private async processWithGemma(input: string): Promise<AIResponse> {
        const prompt = `Eres un asistente para un sistema ERP. Convierte el pedido del usuario en un JSON estructurado.

Reglas IMPORTANTES:
- module debe ser: "inventario", "ventas", "compras", o "clientes"
- action debe ser: "create", "list", "get", "update", o "delete"
- data debe contener los campos específicos

Ejemplos EXACTOS:

Usuario: "crear producto llamado Monitor precio 300 stock 15"
Respuesta: {"module":"inventario","action":"create","data":{"nombre":"Monitor","precio":300,"stock":15,"categoria":"General"}}

Usuario: "mostrar inventario"
Respuesta: {"module":"inventario","action":"list","data":{}}

Usuario: "registrar venta de 2 laptops"
Respuesta: {"module":"ventas","action":"create","data":{"producto_nombre":"laptops","cantidad":2,"cliente_id":1}}

Usuario: "crear cliente Juan Pérez email juan@test.com"
Respuesta: {"module":"clientes","action":"create","data":{"nombre":"Juan Pérez","email":"juan@test.com","telefono":"00000000","direccion":"Por definir"}}

Usuario: "${input}"
Respuesta:`;

        try {
            const response = await hf.chatCompletion({
                model: 'google/gemma-2b-it',
                messages: [{ role: 'user', content: prompt }],
                max_tokens: 200,
                temperature: 0.1,
            });

            const content = response.choices[0].message.content;
            const jsonMatch = content.match(/\{[\s\S]*\}/);

            if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                return {
                    command: parsed,
                    confidence: 0.9,
                    explanation: 'Procesado con Gemma',
                };
            }
        } catch (error) {
            console.error('Error con Gemma, usando fallback:', error);
        }

        return this.parseCommand(input);
    }
}

export const aiService = new AIService();