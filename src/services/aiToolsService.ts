// src/services/aiToolsService.ts
import { inventarioApi, clientesApi, type Producto, type Cliente } from './erpApi';

export interface ToolResult {
    success: boolean;
    message: string;
    data?: any;
    error?: string;
}

export class AIToolsService {

    // Tool 1: Buscar producto por nombre (exacto)
    async searchProductByName(name: string): Promise<ToolResult> {
        try {
            const response = await inventarioApi.list({ search: name, limit: 10 });
            if (response.success && response.data) {
                const productos = response.data as Producto[];
                const exactMatch = productos.find(
                    p => p.nombre.toLowerCase() === name.toLowerCase()
                );

                if (exactMatch) {
                    return {
                        success: true,
                        message: `Producto encontrado: ${exactMatch.nombre}`,
                        data: exactMatch
                    };
                }

                if (productos.length > 0) {
                    return {
                        success: true,
                        message: `Productos similares: ${productos.map(p => p.nombre).join(', ')}`,
                        data: { similar: productos, exact: false }
                    };
                }
            }

            return {
                success: false,
                message: `No se encontró el producto "${name}"`,
                data: null
            };
        } catch (error) {
            return {
                success: false,
                message: `Error al buscar producto: ${error}`,
                error: String(error)
            };
        }
    }

    // Tool 2: Verificar si producto existe (para evitar duplicados)
    async checkProductExists(name: string): Promise<{ exists: boolean; product?: Producto; message: string }> {
        const result = await this.searchProductByName(name);

        if (result.success && result.data) {
            const product = result.data as Producto;
            return {
                exists: true,
                product,
                message: `⚠️ El producto "${name}" YA EXISTE (ID: ${product.id}, Stock: ${product.stock})`
            };
        }

        return {
            exists: false,
            message: `✅ El producto "${name}" no existe. Puedes crearlo.`
        };
    }

    // Tool 3: Crear producto solo si no existe (SAFE)
    async createProductSafe(data: {
        nombre: string;
        precio: number;
        stock: number;
        categoria?: string;
    }): Promise<ToolResult> {
        // Primero verificar si existe
        const check = await this.checkProductExists(data.nombre);

        if (check.exists) {
            return {
                success: false,
                message: check.message,
                data: { existingProduct: check.product, action: 'update_suggested' }
            };
        }

        // No existe, crear
        try {
            const response = await inventarioApi.create(data);
            if (response.success) {
                return {
                    success: true,
                    message: `✅ Producto "${data.nombre}" creado exitosamente`,
                    data: response.data
                };
            }
            return {
                success: false,
                message: response.message || 'Error al crear producto',
                error: response.message
            };
        } catch (error) {
            return {
                success: false,
                message: `Error: ${error}`,
                error: String(error)
            };
        }
    }

    // Tool 4: Actualizar stock de producto existente
    async updateProductStock(productId: number, additionalQuantity: number): Promise<ToolResult> {
        try {
            // Obtener producto actual
            const getResponse = await inventarioApi.getById(productId);
            if (!getResponse.success || !getResponse.data) {
                return {
                    success: false,
                    message: `Producto con ID ${productId} no encontrado`,
                    error: 'PRODUCT_NOT_FOUND'
                };
            }

            const product = getResponse.data as Producto;
            const newStock = product.stock + additionalQuantity;

            // Actualizar
            const updateResponse = await inventarioApi.update(productId, {
                ...product,
                stock: newStock
            });

            if (updateResponse.success) {
                return {
                    success: true,
                    message: `✅ Stock actualizado: ${product.nombre} ahora tiene ${newStock} unidades (anterior: ${product.stock}, añadido: ${additionalQuantity})`,
                    data: updateResponse.data
                };
            }

            return {
                success: false,
                message: updateResponse.message || 'Error al actualizar stock',
                error: updateResponse.message
            };
        } catch (error) {
            return {
                success: false,
                message: `Error: ${error}`,
                error: String(error)
            };
        }
    }

    // Tool 5: Buscar cliente por nombre
    async searchClientByName(name: string): Promise<ToolResult> {
        try {
            const response = await clientesApi.list({ nombre: name, limit: 5 });
            if (response.success && response.data) {
                const clientes = response.data as Cliente[];
                const exactMatch = clientes.find(
                    c => c.nombre.toLowerCase() === name.toLowerCase()
                );

                if (exactMatch) {
                    return {
                        success: true,
                        message: `Cliente encontrado: ${exactMatch.nombre}`,
                        data: exactMatch
                    };
                }
            }

            return {
                success: false,
                message: `No se encontró el cliente "${name}"`,
                data: null
            };
        } catch (error) {
            return {
                success: false,
                message: `Error: ${error}`,
                error: String(error)
            };
        }
    }
}

export const aiTools = new AIToolsService();