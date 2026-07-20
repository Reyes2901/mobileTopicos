import { ToolCall, ToolExecutionContext } from "@/lib/erpIntents";
import { parseOrders } from "@/lib/orderParser";
import { OrderQueue, executeQueue } from "@/lib/erpExecutor";

export interface OrchestratorOptions {
  modelEndpoint: string;
  erpBaseUrl: string;
  maxSteps?: number;
  onStep?: (step: ToolCall) => void;
}

export async function orchestrate(
  userPrompt: string,
  options: OrchestratorOptions
): Promise<ToolExecutionContext> {
  // FIX-04: Contador de seguridad — máximo 1 llamada al modelo por submit
  let modelCallCount = 0;

  console.log("🚀 ORQUESTADOR: Iniciando parseo de órdenes...");

  modelCallCount++;
  if (modelCallCount > 1) {
    throw new Error(`[GUARDIA] El modelo fue llamado ${modelCallCount} veces. Abortando.`);
  }
  const parsed = await parseOrders(userPrompt, options.modelEndpoint);

  console.log("🚀 ORQUESTADOR: Órdenes detectadas:", parsed.ordenes);

  const queue = new OrderQueue(parsed.ordenes);

  console.log("🚀 ORQUESTADOR: Iniciando ejecución de la cola...");
  const executionContext = await executeQueue(queue, {
    erpBaseUrl: options.erpBaseUrl,
    onStep: options.onStep,
  });

  return {
    rawInput: userPrompt,
    steps: executionContext.steps,
    finalMessage: executionContext.finalMessage,
    success: executionContext.success,
  };
}