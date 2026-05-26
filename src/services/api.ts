import axios from 'axios';

// Configuración - CAMBIA ESTA IP por la de tu computadora
// Ejecuta 'ipconfig' en PowerShell para encontrar tu IP local
const API_BASE_URL = 'https://0yu1n0i0hj.execute-api.us-east-1.amazonaws.com/api'; // Para desarrollo local
//const API_BASE_URL = 'http://192.168.0.X:8000'; // Para conexión desde otro dispositivo

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
    timeout: 30000,
});

// Interceptor para manejar errores
api.interceptors.response.use(
    (response) => response,
    (error) => {
        console.error('API Error:', error.response?.data || error.message);
        return Promise.reject(error);
    }
);

// ============ CLIENTES ============
export const clientesAPI = {
    getAll: () => api.get('/clientes/'),
    getById: (id: number) => api.get(`/clientes/${id}`),
    create: (data: any) => api.post('/clientes/', data),
    update: (id: number, data: any) => api.put(`/clientes/${id}`, data),
    delete: (id: number) => api.delete(`/clientes/${id}`),
};

// ============ INVENTARIO ============
export const inventarioAPI = {
    getAll: (params?: { categoria?: string; search?: string }) =>
        api.get('/inventario/', { params }),
    getById: (id: number) => api.get(`/inventario/${id}`),
    create: (data: any) => api.post('/inventario/', data),
    update: (id: number, data: any) => api.put(`/inventario/${id}`, data),
    delete: (id: number) => api.delete(`/inventario/${id}`),
};

// ============ COMPRAS ============
export const comprasAPI = {
    getAll: () => api.get('/compras/'),
    getById: (id: number) => api.get(`/compras/${id}`),
    create: (data: any) => api.post('/compras/', data),
};

// ============ VENTAS ============
export const ventasAPI = {
    getAll: () => api.get('/ventas/'),
    getById: (id: number) => api.get(`/ventas/${id}`),
    create: (data: any) => api.post('/ventas/', data),
};

export default api;