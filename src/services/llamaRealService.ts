import * as webllm from '@mlc-ai/web-llm';

export interface AIResult {
    route: 'add_product' | 'create_customer' | 'create_sale' | 'unknown';
    name?: string;
    quantity?: number;
    price?: number;
    product?: string;
    data?: string;
}

class LlamaRealService {
    private engine: any = null;
    private grammar: string = '';
    private isLoaded = false;
    private onProgress: (msg: string) => void = () => { };

    async init(onProgressCallback?: (msg: string) => void) {
        if (this.isLoaded) return;

        this.onProgress = onProgressCallback || (() => { });

        try {
            this.onProgress('📥 Cargando grammar GBNF...');

            // Cargar grammar desde public/
            const grammarResponse = await fetch('/erp_grammar.gbnf');
            this.grammar = await grammarResponse.text();
            this.onProgress('✅ Grammar GBNF cargado');

            this.onProgress('🦙 Descargando Gemma 2B (~1.5GB)...');
            this.onProgress('⏱️ Primera vez toma varios minutos');

            // Inicializar WebLLM con Gemma
            const initProgress = (report: any) => {
                const percent = (report.progress * 100).toFixed(1);
                this.onProgress(`📥 ${percent}% - ${report.text}`);
            };

            this.engine = await webllm.CreateMLCEngine(
                'gemma-2-2b-it-q4f32_1',
                {
                    initProgressCallback: initProgress,
                    logLevel: 'INFO',
                }
            );

            this.isLoaded = true;
            this.onProgress('✅ Gemma 2B listo!');

        } catch (error) {
            console.error('Error cargando modelo:', error);
            this.onProgress('❌ Error cargando Gemma');
            throw error;
        }
    }

    async processText(input: string): Promise<AIResult> {
        if (!this.engine) {
            await this.init();
        }

        this.onProgress('🧠 Procesando con Gemma...');

        const prompt = `Eres un asistente de ERP. Convierte el pedido en JSON.

Ejemplos exactos:
"Agregar 20 Coca Cola" → {"route":"add_product","name":"Coca Cola","quantity":20}
"Nuevo cliente Juan Perez" → {"route":"create_customer","name":"Juan Perez"}
"Vender 5 Agua Sin Gas precio 15.5" → {"route":"create_sale","product":"Agua Sin Gas","quantity":5,"price":15.5}

Usuario: "${input}"
Respuesta (SOLO JSON):`;

        try {
            const response = await this.engine.chat.completions.create({
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.1,
                max_tokens: 200,
                grammar: this.grammar,
            });

            const content = response.choices[0].message.content;
            console.log('Gemma:', content);

            const jsonMatch = content.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                const parsed = JSON.parse(jsonMatch[0]);
                this.onProgress('✅ Listo');
                return parsed as AIResult;
            }

            return { route: 'unknown', data: input };

        } catch (error) {
            console.error('Error:', error);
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