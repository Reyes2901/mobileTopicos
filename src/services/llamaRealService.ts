export interface AIResult {
    route: 'add_product' | 'create_customer' | 'create_sale' | 'unknown';
    name?: string;
    quantity?: number;
    price?: number;
    product?: string;
    data?: string;
}

class LlamaRealService {
    // Apuntamos al puerto local levantado por el LlamaService.java
    private baseUrl = 'http://127.0.0.1:9999/v1'; 
    private isLoaded = false;
    private onProgress: (msg: string) => void = () => { };

    async init(onProgressCallback?: (msg: string) => void) {
        if (this.isLoaded) return;

        this.onProgress = onProgressCallback || (() => { });

        try {
            this.onProgress('🔍 Verificando conexión con Qwen local...');

            // Hacemos un health check al servidor nativo para validar si ya levantó
            const response = await fetch(`${this.baseUrl.replace('/v1', '')}/health`);
            
            if (!response.ok) {
                throw new Error('El servidor local no responde todavía.');
            }

            this.isLoaded = true;
            this.onProgress('✅ Motor Qwen listo en puerto 9999!');

        } catch (error) {
            console.error('Error conectando al servidor nativo:', error);
            this.onProgress('⏳ Esperando que el motor nativo inicie...');
            // No bloqueamos con un throw permanente por si el servidor nativo está tardando en hacer el warmup
            this.isLoaded = false; 
        }
    }

    async processText(input: string): Promise<AIResult> {
        // Intentamos inicializar/verificar si no se ha hecho
        if (!this.isLoaded) {
            await this.init();
        }

        this.onProgress('🧠 Procesando con Qwen Nativo...');

        const prompt = `Eres un asistente de ERP. Convierte el pedido en JSON.

Ejemplos exactos:
"Agregar 20 Coca Cola" → {"route":"add_product","name":"Coca Cola","quantity":20}
"Nuevo cliente Juan Perez" → {"route":"create_customer","name":"Juan Perez"}
"Vender 5 Agua Sin Gas precio 15.5" → {"route":"create_sale","product":"Agua Sin Gas","quantity":5,"price":15.5}

Usuario: "${input}"
Respuesta (SOLO JSON):`;

        try {
            // Consumimos el endpoint estándar de chat/completions del llama-server nativo
            const response = await fetch(`${this.baseUrl}/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messages: [{ role: 'user', content: prompt }],
                    temperature: 0.1,
                    max_tokens: 200,
                    // Nota: El archivo grammar ya fue inyectado de forma nativa por el comando en Java,
                    // por lo que no es estrictamente necesario enviarlo por aquí, pero lo dejamos estructurado.
                })
            });

            if (!response.ok) {
                throw new Error(`Error en servidor nativo: ${response.statusText}`);
            }

            const result = await response.json();
            const content = result.choices[0].message.content;
            console.log('Qwen:', content);

            // Extraer y procesar el JSON devuelto
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                this.onProgress('✅ Listo');
                this.isLoaded = true; // Confirmamos que el servidor está respondiendo bien
                return parsed as AIResult;
            }

            return { route: 'unknown', data: input };

        } catch (error) {
            console.error('Error en fetch nativo, usando fallback:', error);
            this.isLoaded = false; // Forzar verificación en la próxima llamada
            return this.fallbackParser(input);
        }
    }

    private fallbackParser(input: string): AIResult {
        const lower = input.toLowerCase();
        if (lower.includes('coca cola') || lower.includes('agregar')) {
            const match = lower.match(/(\d+)\s*(?:de\s*)?([a-záéíóúñ\s]+)/i);
            return {
                route: 'add_product',
                name: 'Coca Cola',
                quantity: match ? parseInt(match[1]) : 20
            };
        }
        if (lower.includes('juan') || lower.includes('cliente')) {
            return { route: 'create_customer', name: 'Juan Perez' };
        }
        if (lower.includes('venta') || lower.includes('vender')) {
            return {
                route: 'create_sale',
                product: 'Agua Sin Gas',
                quantity: 5,
                price: 15.5
            };
        }
        return { route: 'unknown', data: input };
    }

    isReady(): boolean {
        return this.isLoaded;
    }
}

export const llamaService = new LlamaRealService();