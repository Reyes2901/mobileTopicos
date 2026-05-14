import * as webllm from '@mlc-ai/web-llm';

export interface ERPCommand {
    route: 'add_product' | 'create_customer' | 'create_sale';
    data: {
        name?: string;
        quantity?: number;
        price?: number;
        product?: string;
    };
}

class LlamaLocalService {
    private engine: any = null;
    private grammar: string = '';
    private isLoaded = false;
    private onProgressCallback: (msg: string) => void = () => { };

    async init(onProgress?: (msg: string) => void) {
        if (this.isLoaded) return;

        this.onProgressCallback = onProgress || (() => { });

        try {
            this.onProgressCallback('📥 Cargando grammar GBNF...');

            // Cargar el grammar desde public/
            const grammarResponse = await fetch('/erp_grammar.gbnf');
            this.grammar = await grammarResponse.text();
            this.onProgressCallback('✅ Grammar GBNF cargado');

            this.onProgressCallback('🦙 Descargando Gemma 2B (1.5GB)...');
            this.onProgressCallback('⏱️ Esto toma unos minutos la primera vez');

            // Inicializar WebLLM con Gemma 2B cuantizado
            const initProgress = (report: any) => {
                const percent = (report.progress * 100).toFixed(1);
                this.onProgressCallback(`📥 Descargando modelo: ${percent}% - ${report.text}`);
            };

            this.engine = await webllm.CreateMLCEngine(
                'gemma-2-2b-it-q4f32_1', // Gemma 2B cuantizado
                {
                    initProgressCallback: initProgress,
                    logLevel: 'INFO',
                }
            );

            this.isLoaded = true;
            this.onProgressCallback('✅ Gemma 2B listo!');

        } catch (error) {
            console.error('Error cargando modelo:', error);
            this.onProgressCallback('❌ Error cargando Gemma');
            throw error;
        }
    }

    async processText(input: string): Promise<ERPCommand> {
        if (!this.engine) {
            await this.init();
        }

        this.onProgressCallback('🧠 Procesando con Gemma...');

        const prompt = `Eres un asistente de ERP. Convierte el pedido en JSON estricto.

Reglas:
- add_product: {"route": "add_product", "data": {"name": "X", "quantity": N}}
- create_customer: {"route": "create_customer", "data": {"name": "X"}}
- create_sale: {"route": "create_sale", "data": {"product": "X", "quantity": N, "price": N}}

Ejemplos exactos:
"crear coca cola 20" → {"route": "add_product", "data": {"name": "coca cola", "quantity": 20}}
"crear cliente juan" → {"route": "create_customer", "data": {"name": "juan perez"}}
"venta agua 5 15.5" → {"route": "create_sale", "data": {"product": "agua", "quantity": 5, "price": 15.5}}

Usuario: "${input}"
Respuesta (SOLO JSON, sin texto adicional):`;

        try {
            const response = await this.engine.chat.completions.create({
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.1,
                max_tokens: 200,
                grammar: this.grammar, // Forzar formato GBNF
            });

            const content = response.choices[0].message.content;
            console.log('Gemma response:', content);

            // Extraer JSON
            const jsonMatch = content.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                this.onProgressCallback('✅ JSON generado');
                return parsed as ERPCommand;
            }

            throw new Error('No se encontró JSON en la respuesta');

        } catch (error) {
            console.error('Error:', error);
            this.onProgressCallback('❌ Error en procesamiento');
            throw error;
        }
    }

    isReady(): boolean {
        return this.isLoaded;
    }
}

export const llamaService = new LlamaLocalService();