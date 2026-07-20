import { CheckCircle2, XCircle, Loader2, ChevronRight } from "lucide-react";
import type { ToolCall, ToolExecutionContext } from "@/lib/erpIntents";

interface ToolStepsDisplayProps {
  steps: ToolCall[];
  isRunning: boolean;
  finalMessage?: string;
  currentTool?: string;
}

const TOOL_LABELS: Record<string, string> = {
  buscar_cliente: "Buscando cliente",
  crear_cliente: "Creando cliente",
  buscar_inventario: "Buscando producto",
  crear_producto: "Creando producto",
  registrar_venta: "Registrando venta",
  registrar_compra: "Registrando compra",
  actualizar_stock: "Actualizando stock",
  consultar_venta: "Consultando venta",
};

function formatTool(tool: string): string {
  return TOOL_LABELS[tool] ?? tool.replace(/_/g, " ");
}

function formatResult(result: unknown): string {
  if (result === null || result === undefined) {
    return "Sin datos";
  }
  if (Array.isArray(result)) {
    return `${(result as unknown[]).length} resultado(s)`;
  }
  if (typeof result === "object" && "id" in (result as Record<string, unknown>)) {
    return `ID: ${(result as { id: number }).id}`;
  }
  return JSON.stringify(result).slice(0, 60) + "…";
}

export function ToolStepsDisplay({
  steps,
  isRunning,
  finalMessage,
  currentTool,
}: ToolStepsDisplayProps) {
  if (steps.length === 0 && !isRunning) {
    return null;
  }

  const completedOk = !isRunning && !!finalMessage;

  return (
    <div className="rounded-xl border border-gray-200 p-4 space-y-2">
      <div className="flex items-center gap-2">
        {isRunning ? (
          <>
            <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
            <span className="text-sm font-medium text-gray-700">Ejecutando…</span>
          </>
        ) : completedOk ? (
          <>
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span className="text-sm font-medium text-green-600">Completado</span>
          </>
        ) : (
          <span className="text-sm font-medium text-gray-700">Pasos</span>
        )}
        {steps.length > 0 && (
          <span className="ml-auto text-xs font-mono px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
            {steps.length}
          </span>
        )}
      </div>

      {steps.length > 0 && (
        <ol className="space-y-1.5">
          {steps.map((step, idx) => (
            <li key={idx} className="flex items-center gap-2">
              {step.error ? (
                <XCircle className="w-4 h-4 shrink-0 text-red-500" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-green-500" />
              )}
              <div className="min-w-0">
                <p className="text-sm text-gray-800 truncate">
                  {formatTool(step.tool)}
                </p>
                <p className="text-xs text-gray-500 truncate">
                  {formatResult(step.result ?? step.error)}
                </p>
              </div>
              {idx < steps.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-gray-300 ml-auto" />
              )}
            </li>
          ))}
        </ol>
      )}

      {isRunning && currentTool && (
        <div className="flex items-center gap-2 text-sm text-blue-600">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{formatTool(currentTool)}…</span>
        </div>
      )}

      {finalMessage && !isRunning && (
        <div className="rounded-lg bg-green-50 border border-green-100 px-3 py-2 text-sm text-green-800">
          {finalMessage}
        </div>
      )}
    </div>
  );
}
