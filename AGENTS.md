# Aura ERP Mobile AI — AGENTS.md

## 1. Descripción del proyecto

App ERP móvil multiplataforma (React/Capacitor + Flutter) con modelo de IA local
(llama.cpp / Gemma-2B). El usuario da órdenes en lenguaje natural (texto o voz);
la IA las parsea, las encola por prioridad y las ejecuta una a una contra el ERP
en FastAPI (AWS). Solo se hacen llamadas HTTP al ERP, el modelo corre 100% local.

## 2. Estructura de carpetas relevante

```
src/
├── lib/
│   └── utils.ts                  # Utilidades compartidas (helpers puros, cn, formatters)
├── components/
│   ├── Layout.tsx                # Layout general de la app (navegación, shell)
│   └── ai/
│       └── AIAssistant.tsx       # Componente UI del asistente de IA
├── screens/
│   ├── AIScreen.tsx              # Pantalla principal de IA (chat, voz, cola de órdenes)
│   ├── Dashboard.tsx             # Pantalla de dashboard / resumen
│   ├── Customers.tsx             # Pantalla CRUD de clientes
│   ├── Inventory.tsx             # Pantalla CRUD de inventario
│   ├── Settings.tsx              # Pantalla de configuración
│   └── Common.tsx                # Elementos comunes entre pantallas
flutter_erp/lib/services/
├── ai_service.dart               # Servicio de IA local (inferencia, parsing de órdenes)
├── ai_tool_service.dart          # Tools/funciones que la IA puede invocar
└── erp_service.dart              # Cliente HTTP hacia el ERP FastAPI
```

- **`src/lib/`**: utilidades puras de TypeScript, sin dependencias de UI.
- **`src/components/`**: componentes React reutilizables (UI). Subcarpeta `ai/` para componentes del asistente.
- **`src/screens/`**: pantallas completas de la app React (una por ruta).
- **`flutter_erp/lib/services/`**: servicios Dart (IA local, tools y cliente ERP) de la app Flutter.

## 3. Contratos de los endpoints ERP reales

Todos los responses tienen wrapper: `{ success: boolean, message: string, data: T }`

### Clientes

| Método | Path | Body / Params | Respuesta `data` |
|--------|------|---------------|------------------|
| POST   | `/api/clientes/`     | `{ nombre, telefono, email, direccion }` | `ClienteResponse` |
| GET    | `/api/clientes/`     | `?skip` `?limit` `?nombre` | `ClienteResponse[]` |
| GET    | `/api/clientes/{id}` | path: `cliente_id` | `ClienteResponse` |
| PUT    | `/api/clientes/{id}` | `{ nombre, telefono, email, direccion }` | `ClienteResponse` |
| DELETE | `/api/clientes/{id}` | path: `cliente_id` | `string` |

### Inventario

| Método | Path | Body / Params | Respuesta `data` |
|--------|------|---------------|------------------|
| POST   | `/api/inventario/`     | `{ nombre, descripcion, precio, stock, categoria }` | `ProductoResponse` |
| GET    | `/api/inventario/`     | `?skip` `?limit` `?categoria` `?search` | `ProductoResponse[]` |
| GET    | `/api/inventario/{id}` | path: `producto_id` | `ProductoResponse` |
| PUT    | `/api/inventario/{id}` | `{ nombre, descripcion, precio, stock, categoria }` | `ProductoResponse` |
| DELETE | `/api/inventario/{id}` | path: `producto_id` | `string` |

### Ventas

| Método | Path | Body / Params | Respuesta `data` |
|--------|------|---------------|------------------|
| POST   | `/api/ventas/`     | `{ cliente_id, productos: [{ producto_id, cantidad }] }` | `VentaResponse` |
| GET    | `/api/ventas/`     | `?skip` `?limit` | `VentaResponse[]` |
| GET    | `/api/ventas/{id}` | path: `venta_id` | `VentaResponse` |

### Compras

| Método | Path | Body / Params | Respuesta `data` |
|--------|------|---------------|------------------|
| POST   | `/api/compras/`     | `{ proveedor, productos: [{ producto_id, cantidad, precio_unitario }] }` | `CompraResponse` |
| GET    | `/api/compras/`     | `?skip` `?limit` `?proveedor` | `CompraResponse[]` |
| GET    | `/api/compras/{id}` | path: `compra_id` | `CompraResponse` |

## 4. ErpIntentType mapping (intent → endpoint)

| Intent | Endpoint |
|--------|----------|
| `crear_cliente`      | `POST /api/clientes/` |
| `buscar_cliente`     | `GET /api/clientes/` (param `nombre`) o `GET /api/clientes/{id}` |
| `actualizar_cliente` | `PUT /api/clientes/{id}` |
| `eliminar_cliente`   | `DELETE /api/clientes/{id}` |
| `crear_producto`     | `POST /api/inventario/` |
| `buscar_inventario`  | `GET /api/inventario/` (params `categoria`, `search`) |
| `actualizar_stock`   | `PUT /api/inventario/{id}` (solo campo `stock`) |
| `registrar_venta`    | `POST /api/ventas/` |
| `consultar_venta`    | `GET /api/ventas/{id}` o `GET /api/ventas/` |
| `registrar_compra`   | `POST /api/compras/` |
| `consultar_compra`   | `GET /api/compras/{id}` o `GET /api/compras/` |

## 5. Flujo de una orden completa

```
┌──────────────────┐
│  Usuario         │
│  (texto o voz)   │
└────────┬─────────┘
         │
         ▼
┌──────────────────────────┐
│ SpeechInput / TextInput  │
└────────┬─────────────────┘
         │ string con la orden
         ▼
┌──────────────────┐
│  parseOrders()   │  ← IA local clasifica intents y prioridad
└────────┬─────────┘
         │ ErpOrder[]
         ▼
┌──────────────────┐
│   OrderQueue     │  ← cola ordenada por prioridad
└────────┬─────────┘
         │ una orden a la vez
         ▼
┌──────────────────────────┐
│   erpExecutor loop       │
│  ┌────────────────────┐  │
│  │ IA local genera    │  │
│  │ params del endpoint│  │
│  └─────────┬──────────┘  │
│            ▼             │
│  ┌────────────────────┐  │
│  │ HTTP fetch al ERP  │  │
│  │ (FastAPI en AWS)   │  │
│  └─────────┬──────────┘  │
└────────────┼─────────────┘
             │ { success, message, data }
             ▼
┌──────────────────┐
│       UI         │  ← muestra resultado y avanza a la siguiente orden
└──────────────────┘
```

## 6. Variables de entorno requeridas

| Variable | Descripción |
|----------|-------------|
| `VITE_ERP_BASE_URL`   | URL base del FastAPI en AWS (sin slash final) |
| `VITE_MODEL_ENDPOINT` | Endpoint del modelo llama.cpp local (ej: `http://localhost:8080/completion`) |

## 7. Reglas para el agente

- No modificar archivos no mencionados en el task.
- Vosk no debe aparecer en código nuevo.
- Toda llamada HTTP al ERP usa `fetch` nativo con `Content-Type: application/json`.
- El executor nunca para la cola por un error en una orden; continúa con la siguiente.
- Todos los archivos `.ts`/`.tsx` deben pasar `tsc --noEmit` sin errores nuevos.
- Los tests usan Vitest, no Jest.
- Flutter: usar `speech_to_text` package (ya en pubspec) o Whisper FFI para audio.
