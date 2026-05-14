import React, { createContext, useContext, useState, ReactNode } from 'react';
import { clientesAPI, inventarioAPI, comprasAPI, ventasAPI } from '../services/api';
import { aiService, AICommand } from '../services/aiService';

interface ERPContextType {
    loading: boolean;
    executeCommand: (command: AICommand) => Promise<any>;
    processNaturalLanguage: (text: string) => Promise<any>;
    showNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

const ERPContext = createContext<ERPContextType | undefined>(undefined);

export const useERP = () => {
    const context = useContext(ERPContext);
    if (!context) throw new Error('useERP must be used within ERPProvider');
    return context;
};

export const ERPProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [loading, setLoading] = useState(false);

    const executeCommand = async (command: AICommand) => {
        const { module, action, data } = command;

        console.log('Ejecutando comando:', { module, action, data });

        setLoading(true);
        try {
            let response;
            switch (module) {
                case 'clientes':
                    if (action === 'create') {
                        // Validar datos mínimos para cliente
                        if (!data.nombre || !data.email) {
                            return { success: false, message: 'Falta nombre o email del cliente' };
                        }
                        response = await clientesAPI.create(data);
                    } else if (action === 'list') {
                        response = await clientesAPI.getAll();
                    } else if (action === 'get') {
                        response = await clientesAPI.getById(data.id);
                    }
                    break;

                case 'inventario':
                    if (action === 'create') {
                        // Validar datos mínimos para producto
                        if (!data.nombre) {
                            return { success: false, message: 'Falta el nombre del producto' };
                        }
                        if (!data.precio) data.precio = 0;
                        if (data.stock === undefined) data.stock = 0;
                        if (!data.categoria) data.categoria = 'General';

                        response = await inventarioAPI.create(data);
                    } else if (action === 'list') {
                        response = await inventarioAPI.getAll();
                    } else if (action === 'get') {
                        response = await inventarioAPI.getById(data.id);
                    }
                    break;

                case 'compras':
                    if (action === 'create') {
                        response = await comprasAPI.create(data);
                    } else if (action === 'list') {
                        response = await comprasAPI.getAll();
                    }
                    break;

                case 'ventas':
                    if (action === 'create') {
                        // Buscar producto por nombre si es necesario
                        let productoId = data.producto_id;
                        if (data.producto_nombre && !productoId) {
                            const productos = await inventarioAPI.getAll();
                            const producto = productos.data.data?.find(
                                (p: any) => p.nombre.toLowerCase().includes(data.producto_nombre.toLowerCase())
                            );
                            if (producto) {
                                productoId = producto.id;
                            } else {
                                return { success: false, message: `No se encontró el producto: ${data.producto_nombre}` };
                            }
                        }

                        const ventaData = {
                            cliente_id: data.cliente_id || 1,
                            productos: [{
                                producto_id: productoId || 1,
                                cantidad: data.cantidad || 1,
                            }],
                        };
                        response = await ventasAPI.create(ventaData);
                    } else if (action === 'list') {
                        response = await ventasAPI.getAll();
                    }
                    break;

                default:
                    return { success: false, message: `Módulo no reconocido: ${module}` };
            }

            return {
                success: true,
                message: `Comando ejecutado en ${module.toUpperCase()}`,
                data: response?.data
            };
        } catch (error: any) {
            console.error('Error ejecutando comando:', error);
            const errorMsg = error.response?.data?.detail?.message || error.response?.data?.message || error.message;
            return { success: false, message: errorMsg };
        } finally {
            setLoading(false);
        }
    };

    const processNaturalLanguage = async (text: string) => {
        console.log('Procesando texto:', text);

        try {
            const aiResponse = await aiService.processCommand(text);

            if (!aiResponse) {
                return { success: false, message: 'No se pudo procesar el comando' };
            }

            if (aiResponse.confidence < 0.6) {
                return {
                    success: false,
                    message: `No estoy seguro de lo que quieres (confianza: ${Math.round(aiResponse.confidence * 100)}%). ¿Podrías reformularlo?\n\nInterpretación: ${aiResponse.explanation}`
                };
            }

            // Mostrar la interpretación antes de ejecutar
            console.log('Interpretación IA:', aiResponse.explanation);

            return await executeCommand(aiResponse.command);
        } catch (error) {
            console.error('Error en processNaturalLanguage:', error);
            return { success: false, message: 'Error al procesar tu solicitud' };
        }
    };

    const showNotification = (message: string, type: 'success' | 'error' | 'info') => {
        console.log(`[${type}] ${message}`);
        // Aquí puedes implementar un toast o alert
        alert(`${type.toUpperCase()}: ${message}`);
    };

    return (
        <ERPContext.Provider value={{ loading, executeCommand, processNaturalLanguage, showNotification }}>
            {children}
        </ERPContext.Provider>
    );
};