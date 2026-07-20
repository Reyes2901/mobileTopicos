"Actúa como un Arquitecto de Software Principal y Technical Writer Experto. Necesito que generes un archivo maestro llamado AGENTS.md en la raíz del proyecto. El objetivo de este archivo es servir de contexto definitivo para que cualquier IA externa entienda el proyecto al 100% de inmediato, sin ambigüedades.

Usando como base el documento actual (agrega el archivo si es necesario) y analizando todo el @Repository, expande y genera un informe técnico profundo que incluya:

Mapa de Arquitectura y Capas: Explica el flujo desde los Entry Points (main_*.dart), pasando por la gestión de estado (Provider/Bloc), la capa de Servicios (services/), hasta la persistencia en Firebase.

SSD (System Sequence Diagrams) conceptuales: Representa en formato de texto o diagramas Mermaid (esencial para que otras IA lo lean) los 3 flujos críticos:

Flujo de Autenticación y Vinculación (Padre genera Key -> Hijo la ingresa -> Actualización de linkedChildUid).

Flujo de Sincronización en Segundo Plano (FGS Hijo -> Captura GPS/Apps -> Escritura indexada en Firestore).

Flujo de Bloqueo de Apps / Notificaciones (Padre presiona UI -> Escritura Firestore/Notification -> Cloud Function -> Push FCM -> Recepción Hijo).

Estructura de Datos (Diccionario de Firestore): Detalla el esquema exacto de cada colección y subcolección, indicando tipos de datos (GeoPoint, Timestamp, Map, etc.), triggers implicados y reglas de seguridad asociadas.

Estado Actual vs Deuda Técnica: Mapea de forma quirúrgica qué archivos manejan qué features y cuáles tienen datos estáticos (como JHLineChart).

Por favor, mantén un tono técnico, sumamente estructurado, usando Markdown limpio y bloques de código Mermaid donde sea necesario para los diagramas."