// src/services/aiToolsService.ts
import { inventarioApi, clientesApi, ventasApi, comprasApi, type Producto, type Cliente } from './erpApi';

export interface ToolResult {
    success: boolean;
    message: string;
    data?: any;
    error?: string;
    needsConfirmation?: boolean;
    conflicts?: any[];
    suggestedAction?: string;
}

export class AIToolsService {

    // ──────────────────────────────────────────────────────────────
    // BÚSQUEDA DIFUSA (Núcleo para encontrar coincidencias)
    // ──────────────────────────────────────────────────────────────

    async findCustomerFuzzy(query: string): Promise<{ customer: Cliente; confidence: number; exact: boolean } | { matches: Cliente[]; ambiguous: true } | null> {
        if (!query || query.trim() === '') return null;

        const queryLower = query.toLowerCase().trim();
        const response = await clientesApi.list(0, 20);

        if (!response.success || !response.data) return null;

        const clientes = response.data as Cliente[];

        const exactMatch = clientes.find(c => c.nombre.toLowerCase() === queryLower);
        if (exactMatch) {
            return { customer: exactMatch, confidence: 1.0, exact: true };
        }

        const matches = clientes.filter(c =>
            c.nombre.toLowerCase().includes(queryLower) ||
            queryLower.includes(c.nombre.toLowerCase().split(' ')[0])
        );

        if (matches.length === 1) {
            return { customer: matches[0], confidence: 0.8, exact: false };
        }

        if (matches.length > 1) {
            return { matches, ambiguous: true };
        }

        const words = queryLower.split(' ');
        const partialMatches = clientes.filter(c => {
            const nameLower = c.nombre.toLowerCase();
            return words.some(word => nameLower.includes(word) && word.length > 2);
        });

        if (partialMatches.length === 1) {
            return { customer: partialMatches[0], confidence: 0.6, exact: false };
        }

        if (partialMatches.length > 1) {
            return { matches: partialMatches, ambiguous: true };
        }

        return null;
    }

    async findProductFuzzy(query: string): Promise<{ product: Producto; confidence: number; exact: boolean } | { matches: Producto[]; ambiguous: true } | null> {
        if (!query || query.trim() === '') return null;

        const queryLower = query.toLowerCase().trim();
        const response = await inventarioApi.list(0, 50);

        if (!response.success || !response.data) return null;

        const productos = response.data as Producto[];

        const exactMatch = productos.find(p => p.nombre.toLowerCase() === queryLower);
        if (exactMatch) {
            return { product: exactMatch, confidence: 1.0, exact: true };
        }

        const matches = productos.filter(p =>
            p.nombre.toLowerCase().includes(queryLower) ||
            queryLower.includes(p.nombre.toLowerCase().split(' ')[0])
        );

        if (matches.length === 1) {
            return { product: matches[0], confidence: 0.8, exact: false };
        }

        if (matches.length > 1) {
            return { matches, ambiguous: true };
        }

        const words = queryLower.split(' ');
        const partialMatches = productos.filter(p => {
            const nameLower = p.nombre.toLowerCase();
            return words.some(word => nameLower.includes(word) && word.length > 2);
        });

        if (partialMatches.length === 1) {
            return { product: partialMatches[0], confidence: 0.6, exact: false };
        }

        if (partialMatches.length > 1) {
            return { matches: partialMatches, ambiguous: true };
        }

        return null;
    }

    // ──────────────────────────────────────────────────────────────
    // EJECUCIÓN DE ACCIONES
    // ──────────────────────────────────────────────────────────────

    async executeAction(action: Record<string, any>): Promise<ToolResult> {
        const route = action.route;

        try {
            switch (route) {
                // ──────────────────────────────────────────────────────────────
                // VENTA
                // ──────────────────────────────────────────────────────────────
                case 'create_sale': {
                    // CORREGIDO: soporta customer_name O customer
                    const customerName = action.customer_name || action.customer;
                    let products = action.products || [];

                    if (action.product_name && !products.length) {
                        products = [{ name: action.product_name, quantity: action.quantity || 1 }];
                    }

                    if (!customerName) {
                        return { success: false, message: '❌ No se especificó el cliente', error: 'MISSING_CUSTOMER' };
                    }

                    if (products.length === 0) {
                        return { success: false, message: '❌ No se especificaron productos', error: 'MISSING_PRODUCTS' };
                    }

                    const customerResult = await this.findCustomerFuzzy(customerName);

                    if (!customerResult) {
                        return {
                            success: false,
                            message: `❌ No se encontró ningún cliente similar a "${customerName}". ¿Quieres crearlo?`,
                            needsConfirmation: true,
                            suggestedAction: 'create_customer',
                            data: { name: customerName }
                        };
                    }

                    if ('ambiguous' in customerResult) {
                        const matches = customerResult.matches;
                        let message = `⚠️ **Varios clientes coinciden con "${customerName}":**\n\n`;
                        matches.forEach((c, i) => {
                            message += `${i + 1}. **${c.nombre}** (ID: ${c.id})\n`;
                        });
                        message += `\nResponde con el número o el nombre completo.`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const customer = customerResult.customer;

                    const resolvedProducts = [];
                    for (const item of products) {
                        const productResult = await this.findProductFuzzy(item.name);

                        if (!productResult) {
                            return {
                                success: false,
                                message: `❌ No se encontró ningún producto similar a "${item.name}". ¿Quieres crearlo?`,
                                needsConfirmation: true,
                                suggestedAction: 'add_product',
                                data: { name: item.name, price: 0, stock: 0 }
                            };
                        }

                        if ('ambiguous' in productResult) {
                            const matches = productResult.matches;
                            let message = `⚠️ **Varios productos coinciden con "${item.name}":**\n\n`;
                            matches.forEach((p, i) => {
                                message += `${i + 1}. **${p.nombre}** (Stock: ${p.stock}, Precio: $${p.precio})\n`;
                            });
                            message += `\nResponde con el número o el nombre completo.`;
                            return { success: false, message, needsConfirmation: true, conflicts: matches };
                        }

                        const product = productResult.product;
                        resolvedProducts.push({
                            producto_id: product.id,
                            cantidad: item.quantity
                        });
                    }

                    const response = await ventasApi.create({
                        cliente_id: customer.id,
                        productos: resolvedProducts
                    });

                    let message = response.message || `✅ Venta realizada: **${customer.nombre}** compró `;
                    message += resolvedProducts.map(p => `${p.cantidad} producto(s)`).join(', ');

                    return {
                        success: response.success,
                        message,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // COMPRA
                // ──────────────────────────────────────────────────────────────
                case 'create_purchase': {
                    const supplier = action.supplier || action.proveedor || 'Proveedor IA';
                    let products = action.products || [];

                    if (action.product_name && !products.length) {
                        products = [{ name: action.product_name, quantity: action.quantity || 1, price: action.price || 1 }];
                    }

                    const resolvedProducts = [];
                    for (const item of products) {
                        const productResult = await this.findProductFuzzy(item.name);
                        let productId: number;

                        if (!productResult) {
                            const newProduct = await inventarioApi.create({
                                nombre: item.name,
                                precio: item.price,
                                stock: 0,
                                categoria: 'General'
                            });
                            if (newProduct.success && newProduct.data) {
                                productId = newProduct.data.id;
                            } else {
                                return {
                                    success: false,
                                    message: `❌ No se pudo crear el producto "${item.name}" para la compra`,
                                    error: 'PRODUCT_CREATION_FAILED'
                                };
                            }
                        } else if ('product' in productResult) {
                            productId = productResult.product.id;
                        } else {
                            const matches = productResult.matches;
                            let message = `⚠️ **Varios productos coinciden con "${item.name}":**\n\n`;
                            matches.forEach((p, i) => {
                                message += `${i + 1}. **${p.nombre}** (Stock: ${p.stock})\n`;
                            });
                            message += `\nResponde con el número o el nombre completo.`;
                            return { success: false, message, needsConfirmation: true, conflicts: matches };
                        }

                        resolvedProducts.push({
                            producto_id: productId,
                            cantidad: item.quantity,
                            precio_unitario: item.price
                        });
                    }

                    const response = await comprasApi.create({
                        proveedor: supplier,
                        productos: resolvedProducts
                    });

                    return {
                        success: response.success,
                        message: response.message || `✅ Compra registrada: ${resolvedProducts.length} producto(s) de ${supplier}`,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // CREAR PRODUCTO
                // ──────────────────────────────────────────────────────────────
                case 'add_product': {
                    const productName = action.name || action.nombre;

                    const existing = await this.findProductFuzzy(productName);

                    if (existing && 'product' in existing) {
                        return {
                            success: false,
                            message: `⚠️ Producto similar ya existe: **${existing.product.nombre}**. ¿Quieres añadir stock en su lugar?`,
                            needsConfirmation: true,
                            suggestedAction: 'add_stock',
                            data: { name: existing.product.nombre, quantity: action.stock || 0, existingProduct: existing.product }
                        };
                    }

                    if (existing && 'ambiguous' in existing) {
                        const matches = existing.matches;
                        let message = `⚠️ **Varios productos similares existen:**\n\n`;
                        matches.forEach((p, i) => {
                            message += `${i + 1}. **${p.nombre}** (Stock: ${p.stock})\n`;
                        });
                        message += `\n¿Quieres crear uno nuevo o añadir stock a uno existente?`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const response = await inventarioApi.create({
                        nombre: productName,
                        precio: action.price || 0,
                        stock: action.stock || 0,
                        categoria: action.category || action.categoria || 'General'
                    });

                    return {
                        success: response.success,
                        message: response.message || `✅ Producto "${productName}" creado exitosamente`,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // AÑADIR STOCK
                // ──────────────────────────────────────────────────────────────
                case 'add_stock': {
                    const productName = action.name || action.nombre;

                    const productResult = await this.findProductFuzzy(productName);

                    if (!productResult) {
                        return {
                            success: false,
                            message: `❌ No se encontró el producto "${productName}". ¿Quieres crearlo?`,
                            needsConfirmation: true,
                            suggestedAction: 'add_product',
                            data: { name: productName, price: 0, stock: action.quantity }
                        };
                    }

                    if ('ambiguous' in productResult) {
                        const matches = productResult.matches;
                        let message = `⚠️ **Varios productos coinciden con "${productName}":**\n\n`;
                        matches.forEach((p, i) => {
                            message += `${i + 1}. **${p.nombre}** (Stock actual: ${p.stock})\n`;
                        });
                        message += `\n¿A cuál quieres añadir stock? Responde con el número.`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const product = productResult.product;
                    const response = await inventarioApi.addStock(product.id, action.quantity);

                    return {
                        success: response.success,
                        message: response.message || `✅ Stock añadido: +${action.quantity} a **${product.nombre}** (ahora ${response.data?.stock})`,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // ACTUALIZAR PRECIO
                // ──────────────────────────────────────────────────────────────
                case 'update_product': {
                    const productName = action.name || action.nombre;

                    const productResult = await this.findProductFuzzy(productName);

                    if (!productResult) {
                        return {
                            success: false,
                            message: `❌ No se encontró el producto "${productName}"`,
                            error: 'PRODUCT_NOT_FOUND'
                        };
                    }

                    if ('ambiguous' in productResult) {
                        const matches = productResult.matches;
                        let message = `⚠️ **Varios productos coinciden con "${productName}":**\n\n`;
                        matches.forEach((p, i) => {
                            message += `${i + 1}. **${p.nombre}** (Precio actual: $${p.precio})\n`;
                        });
                        message += `\n¿A cuál quieres actualizar el precio? Responde con el número.`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const product = productResult.product;
                    const response = await inventarioApi.updatePrice(product.id, action.price);

                    return {
                        success: response.success,
                        message: response.message || `✅ Precio actualizado: **${product.nombre}** ahora cuesta $${action.price} (antes $${product.precio})`,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // RENOMBRAR PRODUCTO
                // ──────────────────────────────────────────────────────────────
                case 'rename_product': {
                    const oldName = action.old_name;
                    const newName = action.new_name;

                    if (!oldName || !newName) {
                        return { success: false, message: '❌ Se requiere old_name y new_name para renombrar', error: 'MISSING_PARAMS' };
                    }

                    const productResult = await this.findProductFuzzy(oldName);

                    if (!productResult) {
                        return {
                            success: false,
                            message: `❌ No se encontró el producto "${oldName}"`,
                            error: 'PRODUCT_NOT_FOUND'
                        };
                    }

                    if ('ambiguous' in productResult) {
                        const matches = productResult.matches;
                        let message = `⚠️ **Varios productos coinciden con "${oldName}":**\n\n`;
                        matches.forEach((p, i) => {
                            message += `${i + 1}. **${p.nombre}**\n`;
                        });
                        message += `\n¿A cuál quieres renombrar? Responde con el número.`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const product = productResult.product;
                    const response = await inventarioApi.update(product.id, { nombre: newName });

                    return {
                        success: response.success,
                        message: response.message || `✅ Producto renombrado: **${product.nombre}** → **${newName}**`,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // CREAR CLIENTE
                // ──────────────────────────────────────────────────────────────
                case 'create_customer': {
                    const customerName = action.name || action.nombre;

                    const existing = await this.findCustomerFuzzy(customerName);

                    if (existing && 'customer' in existing) {
                        return {
                            success: false,
                            message: `⚠️ Cliente similar ya existe: **${existing.customer.nombre}** (ID: ${existing.customer.id}). ¿Quieres usar ese?`,
                            needsConfirmation: true,
                            data: { existingCustomer: existing.customer }
                        };
                    }

                    const response = await clientesApi.create({
                        nombre: customerName,
                        email: action.email || `${customerName.toLowerCase().replace(/\s/g, '.')}@mail.com`,
                        telefono: action.phone || action.telefono || ''
                    });

                    return {
                        success: response.success,
                        message: response.message || `✅ Cliente "${customerName}" creado exitosamente`,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // ACTUALIZAR CLIENTE
                // ──────────────────────────────────────────────────────────────
                case 'update_customer': {
                    const customerName = action.name || action.nombre;
                    const newName = action.new_name;
                    const newPhone = action.phone || action.telefono;
                    const newEmail = action.email;

                    const customerResult = await this.findCustomerFuzzy(customerName);

                    if (!customerResult) {
                        return {
                            success: false,
                            message: `❌ No se encontró el cliente "${customerName}"`,
                            error: 'CUSTOMER_NOT_FOUND'
                        };
                    }

                    if ('ambiguous' in customerResult) {
                        const matches = customerResult.matches;
                        let message = `⚠️ **Varios clientes coinciden con "${customerName}":**\n\n`;
                        matches.forEach((c, i) => {
                            message += `${i + 1}. **${c.nombre}** (ID: ${c.id})\n`;
                        });
                        message += `\n¿Cuál quieres actualizar? Responde con el número.`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const customer = customerResult.customer;

                    const updateData: any = {};
                    if (newName) updateData.nombre = newName;
                    if (newPhone) updateData.telefono = newPhone;
                    if (newEmail) updateData.email = newEmail;

                    const response = await clientesApi.update(customer.id, updateData);

                    let changes = [];
                    if (newName) changes.push(`nombre: "${customer.nombre}" → "${newName}"`);
                    if (newPhone) changes.push(`teléfono: "${customer.telefono}" → "${newPhone}"`);
                    if (newEmail) changes.push(`email: "${customer.email}" → "${newEmail}"`);

                    return {
                        success: response.success,
                        message: response.message || `✅ Cliente actualizado: ${changes.join(', ')}`,
                        data: response.data
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // BUSCAR PRODUCTO
                // ──────────────────────────────────────────────────────────────
                case 'search_product': {
                    const query = action.query || action.name;
                    const result = await this.findProductFuzzy(query);

                    if (!result) {
                        return { success: false, message: `No se encontraron productos para "${query}"`, data: null };
                    }

                    if ('product' in result) {
                        const p = result.product;
                        return {
                            success: true,
                            message: `🔍 **Producto encontrado:**\n\n• **${p.nombre}**\n• Stock: ${p.stock}\n• Precio: $${p.precio}\n• Categoría: ${p.categoria || 'General'}`,
                            data: p
                        };
                    }

                    const matches = result.matches;
                    let message = `🔍 **Resultados para "${query}":**\n\n`;
                    matches.forEach(p => {
                        message += `• **${p.nombre}** - Stock: ${p.stock} - $${p.precio}\n`;
                    });
                    return { success: true, message, data: matches };
                }

                // ──────────────────────────────────────────────────────────────
                // BUSCAR CLIENTE
                // ──────────────────────────────────────────────────────────────
                case 'search_customer': {
                    const query = action.query || action.name;
                    const result = await this.findCustomerFuzzy(query);

                    if (!result) {
                        return { success: false, message: `No se encontraron clientes para "${query}"`, data: null };
                    }

                    if ('customer' in result) {
                        const c = result.customer;
                        return {
                            success: true,
                            message: `🔍 **Cliente encontrado:**\n\n• **${c.nombre}**\n• Email: ${c.email}\n• Teléfono: ${c.telefono || 'N/A'}`,
                            data: c
                        };
                    }

                    const matches = result.matches;
                    let message = `🔍 **Resultados para "${query}":**\n\n`;
                    matches.forEach(c => {
                        message += `• **${c.nombre}** - ${c.email}\n`;
                    });
                    return { success: true, message, data: matches };
                }

                // ──────────────────────────────────────────────────────────────
                // LISTAR PRODUCTOS
                // ──────────────────────────────────────────────────────────────
                case 'list_products': {
                    const response = await inventarioApi.list();
                    if (response.success && response.data) {
                        const productos = response.data as Producto[];
                        if (productos.length === 0) {
                            return { success: false, message: '📦 No hay productos registrados', data: null };
                        }
                        let message = `📦 **Productos (${productos.length}):**\n\n`;
                        productos.forEach(p => {
                            message += `• **${p.nombre}** - Stock: ${p.stock} - $${p.precio}\n`;
                        });
                        return { success: true, message, data: productos };
                    }
                    return { success: false, message: 'Error al listar productos', data: null };
                }

                // ──────────────────────────────────────────────────────────────
                // LISTAR CLIENTES
                // ──────────────────────────────────────────────────────────────
                case 'list_customers': {
                    const response = await clientesApi.list();
                    if (response.success && response.data) {
                        const clientes = response.data as Cliente[];
                        if (clientes.length === 0) {
                            return { success: false, message: '👥 No hay clientes registrados', data: null };
                        }
                        let message = `👥 **Clientes (${clientes.length}):**\n\n`;
                        clientes.forEach(c => {
                            message += `• **${c.nombre}** - ${c.email}\n`;
                        });
                        return { success: true, message, data: clientes };
                    }
                    return { success: false, message: 'Error al listar clientes', data: null };
                }

                // ──────────────────────────────────────────────────────────────
                // ELIMINAR PRODUCTO
                // ──────────────────────────────────────────────────────────────
                case 'delete_product': {
                    const productName = action.name || action.nombre;

                    const productResult = await this.findProductFuzzy(productName);

                    if (!productResult) {
                        return {
                            success: false,
                            message: `❌ No se encontró el producto "${productName}"`,
                            error: 'PRODUCT_NOT_FOUND'
                        };
                    }

                    if ('ambiguous' in productResult) {
                        const matches = productResult.matches;
                        let message = `⚠️ **Varios productos coinciden con "${productName}":**\n\n`;
                        matches.forEach((p, i) => {
                            message += `${i + 1}. **${p.nombre}** (ID: ${p.id})\n`;
                        });
                        message += `\n¿Cuál quieres eliminar? Responde con el número.`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const product = productResult.product;
                    const response = await inventarioApi.delete(product.id);

                    return {
                        success: response.success,
                        message: response.success ? `✅ Producto "${product.nombre}" eliminado` : response.message || 'Error al eliminar',
                        data: null
                    };
                }

                // ──────────────────────────────────────────────────────────────
                // ELIMINAR CLIENTE
                // ──────────────────────────────────────────────────────────────
                case 'delete_customer': {
                    const customerName = action.name || action.nombre;

                    const customerResult = await this.findCustomerFuzzy(customerName);

                    if (!customerResult) {
                        return {
                            success: false,
                            message: `❌ No se encontró el cliente "${customerName}"`,
                            error: 'CUSTOMER_NOT_FOUND'
                        };
                    }

                    if ('ambiguous' in customerResult) {
                        const matches = customerResult.matches;
                        let message = `⚠️ **Varios clientes coinciden con "${customerName}":**\n\n`;
                        matches.forEach((c, i) => {
                            message += `${i + 1}. **${c.nombre}** (ID: ${c.id})\n`;
                        });
                        message += `\n¿Cuál quieres eliminar? Responde con el número.`;
                        return { success: false, message, needsConfirmation: true, conflicts: matches };
                    }

                    const customer = customerResult.customer;
                    const response = await clientesApi.delete(customer.id);

                    return {
                        success: response.success,
                        message: response.success ? `✅ Cliente "${customer.nombre}" eliminado` : response.message || 'Error al eliminar',
                        data: null
                    };
                }

                default:
                    return { success: false, message: `Acción no soportada: ${route}`, error: 'UNKNOWN_ROUTE' };
            }
        } catch (error: any) {
            return { success: false, message: `Error: ${error.message || error}`, error: String(error) };
        }
    }
}

export const aiTools = new AIToolsService();