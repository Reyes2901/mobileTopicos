Tarea 2: Asegurar que dispatchAiCommand normalice en TODOS los casos
Archivo: src/services/erpDispatcher.ts

Acción: Importar normalize desde erpApi.ts y usarlo en todas las búsquedas.

Cambios necesarios:

typescript
import { normalize } from './erpApi'; // Añadir al inicio

// En create_sale (búsqueda de cliente y productos):
const normalizedCustomer = normalize(customerName);
const clientResult = await clientesApi.list(0, 10, customerName);
const exactMatch = clientResult.data.find(c => normalize(c.nombre) === normalizedCustomer);

// En create_purchase (búsqueda de productos):
const normalizedProduct = normalize(item.name);
const productResult = await inventarioApi.list(0, 10, item.name);
const exactProduct = productResult.data.find(p => normalize(p.nombre) === normalizedProduct);
Verificar que add_stock y update_product ya usan normalize. Si no, agregarlo también.

Tarea 3: Mostrar y persistir el JSON en AIScreen.tsx
Archivo: src/screens/AIScreen.tsx

Acción: Añadir estado lastPayload y mostrarlo en un panel.

Código a añadir:

typescript
// Nuevos estados
const [lastPayload, setLastPayload] = useState<Record<string, any> | null>(() => {
  const saved = localStorage.getItem('ai_last_payload');
  return saved ? JSON.parse(saved) : null;
});

// Guardar en localStorage cuando cambie
useEffect(() => {
  if (lastPayload) {
    localStorage.setItem('ai_last_payload', JSON.stringify(lastPayload));
  } else {
    localStorage.removeItem('ai_last_payload');
  }
}, [lastPayload]);

// Función para limpiar
const clearPayload = () => {
  setLastPayload(null);
  localStorage.removeItem('ai_last_payload');
};
En el JSX, después de ToolStepsDisplay, añadir el panel de resultado:

tsx
{lastPayload && (
  <div className="bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
    <div className="px-4 py-3 bg-slate-900 flex justify-between items-center">
      <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">
        📦 JSON enviado al ERP
      </span>
      <button
        onClick={clearPayload}
        className="text-xs text-red-400 hover:text-red-300"
      >
        Descartar
      </button>
    </div>
    <pre className="px-5 py-4 bg-slate-950 font-mono text-xs text-green-400 overflow-x-auto whitespace-pre-wrap max-h-56">
      {JSON.stringify(lastPayload, null, 2)}
    </pre>
  </div>
)}
Capturar el payload en la ejecución:

Modifica executeQueue para que acepte onPayload y llámalo desde erpExecutor. O, más simple: en AIScreen.tsx, cuando se ejecute el orquestador, si context.steps tiene algún paso, toma el último paso y extrae el payload que se envió (debes hacer que erpExecutor devuelva el payload en order.resultado).

La forma más sencilla: En erpExecutor.ts, después de llamar a dispatchAiCommand, guarda el payload en order (ej. order.payload = payload). Luego en AIScreen, al recibir context, itera los pasos y si alguno tiene payload, lo muestra.
