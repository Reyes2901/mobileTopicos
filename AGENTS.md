# Aura ERP Mobile AI - Proyecto Dual (React + Flutter)

## Descripción General

Este es un proyecto multiplataforma educativo enfocado en tópicos de desarrollo móvil y aplicaciones con IA. Combina dos vertientes:

1. **flutter_erp**: Aplicación móvil Flutter con ERP e IA local integrada (Gemma-2B vía llama.cpp).
2. **react-example** (`src/`): Aplicación web React (ERP) con AI Studio de Google Gemini, empaquetable como app móvil con **Capacitor**.

App ID en Capacitor: `com.reyes.mobiletopicos`

---

## Estructura del Proyecto

```
aura-erp-mobile-ai/
├── flutter_erp/                    # App móvil Flutter
│   ├── pubspec.yaml                # Dependencias Flutter
│   ├── assets/
│   │   ├── models/gemma.gguf       # Modelo IA local
│   │   ├── prompts/erp_prompt.txt
│   │   └── grammar/erp.gbnf
│   └── lib/
│       ├── main.dart
│       ├── config/                 # Configuración de la app
│       ├── routes/
│       │   └── router.dart         # Go Router
│       ├── services/
│       │   ├── ai_service.dart     # Integración Gemma-2B
│       │   └── erp_service.dart    # Lógica ERP (Dio)
│       └── presentation/
│           └── screens/
│               ├── splash_screen.dart
│               ├── login_screen.dart
│               ├── home_screen.dart
│               ├── ai_home_screen.dart
│               ├── customers_screen.dart
│               ├── inventory_screen.dart
│               └── settings_screen.dart
├── src/                            # App React (web/Capacitor)
│   ├── App.tsx                     # Router principal
│   ├── main.tsx
│   ├── index.css
│   ├── components/
│   │   └── Layout.tsx              # Shell con navegación
│   ├── lib/
│   │   └── utils.ts
│   └── screens/
│       ├── Dashboard.tsx
│       ├── AIScreen.tsx            # Chat con Gemini API
│       ├── Customers.tsx
│       ├── Inventory.tsx
│       ├── Settings.tsx
│       └── Common.tsx              # Sales, Purchases, History, JsonPreview
├── android/                        # Build Capacitor Android
├── dist/                           # Output del build web
├── index.html
├── capacitor.config.ts             # Config Capacitor (appId, webDir)
├── vite.config.ts                  # Vite + Tailwind v4 + alias @/
├── tsconfig.json                   # Target ES2022, jsx react-jsx
├── package.json
├── .env.example                    # Plantilla de variables de entorno
└── README.md
```

---

## Reglas Críticas de Desarrollo

> [!CAUTION]
> Todo agente **DEBE** respetar estas reglas antes de generar o modificar código en este repositorio. Ignorarlas provocará errores de compilación o comportamiento inesperado.

| # | Regla | Detalle |
|---|---|---|
| 1 | **Tailwind CSS v4** | Usamos la integración Vite (`@tailwindcss/vite`). **NO** busques ni crees un archivo `tailwind.config.js`; la configuración se realiza dentro de `index.css` y el plugin de Vite. |
| 2 | **Alias `@/`** | El alias `@/` apunta a la **raíz del proyecto**, no a la carpeta `src/`. Ejemplo: `@/src/components/Layout` es correcto; `@/components/Layout` **NO** lo es. |
| 3 | **Variables de Entorno** | `GEMINI_API_KEY` se expone al cliente vía `vite.config.ts` (`define: { ... process.env.GEMINI_API_KEY }`). Para desarrollo local se usa `.env.local`. En AI Studio, `GEMINI_API_KEY` y `APP_URL` se inyectan automáticamente desde los Secrets del panel. |
| 4 | **HMR en AI Studio** | El Hot Module Replacement se desactiva automáticamente cuando `DISABLE_HMR=true`. No intentes forzar HMR en ese entorno. |
| 5 | **Flutter SDK** | Se requiere versión **>= 3.0.0**. |
| 6 | **App ID Capacitor** | El `appId` es `com.reyes.mobiletopicos`. No lo cambies sin coordinación. |

---

## Stack Tecnológico

### React Web / Capacitor

| Categoría | Librería | Versión |
|---|---|---|
| Framework | React | ^19.0.1 |
| Build | Vite | ^6.2.3 |
| Lenguaje | TypeScript | ~5.8.2 |
| Styling | Tailwind CSS v4 (plugin Vite) | ^4.1.14 |
| Animaciones | Motion (motion/react) | ^12.23.24 |
| Routing | React Router DOM | ^7.15.0 |
| Backend | Express.js | ^4.21.2 |
| AI | @google/genai | ^1.29.0 |
| Charting | Recharts | ^3.8.1 |
| UI Icons | Lucide React | ^0.546.0 |
| Utilidades | clsx + tailwind-merge | ^2 / ^3 |
| Mobile | Capacitor (core + android + cli) | ^8.3.4 |

### Flutter (Móvil)

| Categoría | Paquete | Versión |
|---|---|---|
| Estado | flutter_riverpod + riverpod | ^2.4.9 |
| Estado alt. | provider | ^6.1.1 |
| Routing | go_router | ^12.1.3 |
| HTTP | dio | ^5.3.3 |
| Speech | speech_to_text | ^6.6.0 |
| Permisos | permission_handler | ^11.1.0 |
| Fuentes | google_fonts | ^6.1.0 |
| Animaciones | flutter_spinkit | ^5.2.0 |
| Storage | path_provider | ^2.1.1 |
| Serialización | json_annotation + json_serializable | ^4.8.1 / ^6.7.1 |
| IA Local | Gemma-2B GGUF vía llama.cpp FFI | (pseudo-package) |

---

## Variables de Entorno

Crear `.env.local` en la raíz (ver `.env.example`):
```
GEMINI_API_KEY="tu_clave_aqui"
APP_URL="http://localhost:3000"
```
> En AI Studio, `GEMINI_API_KEY` y `APP_URL` se inyectan automáticamente desde los Secrets del panel.

---

## Rutas React (src/App.tsx)

| Path | Componente |
|---|---|
| `/` | `Dashboard` |
| `/ai` | `AIScreen` (chat Gemini) |
| `/customers` | `Customers` |
| `/inventory` | `Inventory` |
| `/sales` | `Sales` |
| `/purchases` | `Purchases` |
| `/history` | `History` |
| `/settings` | `Settings` |
| `/json-preview` | `JsonPreview` |

---

## Scripts Disponibles

```bash
npm install          # Instalar dependencias
npm run dev          # Dev server (http://localhost:3000, host 0.0.0.0)
npm run build        # Build para producción / Capacitor sync
npm run preview      # Preview del build
npm run lint         # Verificar tipos TypeScript (tsc --noEmit)
npm run clean        # Limpiar dist/ y server.js
```

---

## Configuración Inicial

1. Instalar dependencias:
   ```bash
   npm install
   ```

2. Configurar API Key:
   ```bash
   cp .env.example .env.local
   # Editar .env.local con tu GEMINI_API_KEY
   ```

3. Ejecutar en dev:
   ```bash
   npm run dev
   ```

4. (Opcional) Build + sync Capacitor Android:
   ```bash
   npm run build
   npx cap sync android
   npx cap open android
   ```

---

## Características Principales

### React / Capacitor App
- ERP web con módulos: Dashboard, Clientes, Inventario, Ventas, Compras, Historial
- Chat con Google Gemini AI (`AIScreen`)
- UI con Tailwind CSS v4 y animaciones Motion
- Enrutamiento con React Router v7
- Empaquetado móvil Android via Capacitor 8

### Flutter App (`aura_erp_ai`)
- ERP móvil con pantallas: Splash, Login, Home, AI Home, Clientes, Inventario, Settings
- IA local con Gemma-2B GGUF (llama.cpp FFI)
- Reconocimiento de voz (Speech-to-Text)
- Gestión de estado con Riverpod
- Navegación con Go Router
- HTTP con Dio para servicios ERP

---

## Notas Adicionales

- La app React está desplegada en AI Studio: https://ai.studio/apps/92a6133c-ff44-4c4d-a78e-882e63cbf3c1
- Última actualización de dependencias: **Mayo 2026**
