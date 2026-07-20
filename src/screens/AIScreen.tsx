import { useState, useEffect, useRef } from 'react';
import {
  Send, Loader2, Mic, Copy, Save, Trash2, Terminal,
  FileJson, ChevronDown, CheckCircle2, XCircle, Wifi, WifiOff
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../lib/utils';
import { orchestrate } from '@/lib/toolOrchestrator';
import { ToolStepsDisplay } from '@/components/ToolStepsDisplay';
import type { ToolCall, ToolExecutionContext, ErpIntentType } from '@/lib/erpIntents';
import AudioInput from '@/components/AudioInput';

import {
  initWhisperModel,
  isWhisperSupported,
  requestMicrophonePermission,
  startRecording,
  stopRecordingAndTranscribe,
  startWebSpeech,
  stopWebSpeech,
} from '../lib/whisperService';
import { Capacitor } from '@capacitor/core';

// ─── Types ────────────────────────────────────────────────────────────────────
interface HistoryItem {
  id: number;
  text: string;
  date: string;
}

export function AIScreen() {
  const abortRef = useRef<AbortController | null>(null);
  // FIX-04: Ref guard — previene re-entrada por React batching
  const isRunningRef = useRef(false);

  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [partialText, setPartialText] = useState('');
  const [showLog, setShowLog] = useState(false);

  const copyToClipboard = async (data: any) => {
    if (!data) return;
    const text = JSON.stringify(data, null, 2);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = text;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      alert('JSON copiado al portapapeles');
    } catch (err) {
      console.error('Error al copiar:', err);
      alert('Error al copiar el resultado');
    }
  };

  // Estados del loop cíclico de tools (orchestrate)
  const [isRunning, setIsRunning] = useState(false);
  const [liveSteps, setLiveSteps] = useState<ToolCall[]>([]);
  const [context, setContext] = useState<ToolExecutionContext | null>(null);
  const [currentTool, setCurrentTool] = useState<string | undefined>(undefined);

  const clearResult = () => {
    setContext(null);
    setLiveSteps([]);
    localStorage.removeItem('ai_last_result');
  };

  // Cargar contexto desde localStorage al montar el componente
  useEffect(() => {
    const saved = localStorage.getItem('ai_last_result');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          // Si tiene estructura de ToolExecutionContext completa
          if ('steps' in parsed && Array.isArray(parsed.steps)) {
            setContext(parsed);
            setLiveSteps(parsed.steps);
          } else {
            // Caso contrario (formato anterior), construir context dummy
            const dummy: ToolExecutionContext = {
              rawInput: '',
              steps: [{
                tool: (parsed.route as ErpIntentType) || 'desconocido',
                params: parsed,
                dispatchInfo: {
                  endpoint: '',
                  method: '',
                  payload: parsed,
                  aiJson: parsed,
                },
                result: parsed
              }],
              finalMessage: 'Restaurado de localStorage',
              success: true
            };
            setContext(dummy);
            setLiveSteps(dummy.steps);
          }
        }
      } catch (e) {
        console.error('Error parsing saved context:', e);
      }
    }
  }, []);

  // Guardar contexto en localStorage al actualizarse
  useEffect(() => {
    if (context) {
      localStorage.setItem('ai_last_result', JSON.stringify(context));
    }
  }, [context]);

  // Estados para el control del modelo Whisper local
  const [modelReady, setModelReady] = useState(false);

  // Evitar bucles infinitos de inicialización con una referencia de control
  const isInitializedRef = useRef(false);

  const [history, setHistory] = useState<HistoryItem[]>([
    { id: 1, text: 'Agregar 20 Coca Cola al inventario a 3.50', date: 'Hace 5 min' },
    { id: 2, text: 'Nuevo cliente María González', date: 'Hace 10 min' },
  ]);

  // ──────────────────────────────────────────────────────────────────────────
  // INITIALIZATION (WHISPER LOADING)
  // ──────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    // Previene duplicados por React StrictMode
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    let isMounted = true;

    // Inicializar modelo Whisper en Android nativo
    console.log('[AIScreen] Iniciando modelo de voz local...');
    initWhisperModel(
      () => {
        if (!isMounted) return;
        console.log('[AIScreen] Whisper listo para usar offline.');
        setModelReady(true);
      },
      (err) => {
        if (!isMounted) return;
        console.error('[AIScreen] Error cargando modelo Whisper:', err);
      }
    );

    return () => {
      isMounted = false;
      abortRef.current?.abort();
    };
  }, []);

  // ──────────────────────────────────────────────────────────────────────────
  // MANEJADOR DE VOZ OFFLINE CON COACCIÓN DE PERMISOS NATIVOS
  // ──────────────────────────────────────────────────────────────────────────
  const handleSpeech = async () => {
    try {
      if (!modelReady) {
        alert('El modelo de voz se está inicializando. Espera un momento.');
        return;
      }

      if (!isWhisperSupported()) {
        alert('Reconocimiento de voz no disponible en este dispositivo.');
        return;
      }

      if (isListening) {
        setIsListening(false);
        setPartialText('Transcribiendo...');

        if (Capacitor.isNativePlatform()) {
          const finalResult = await stopRecordingAndTranscribe();
          setPartialText('');
          if (finalResult.trim()) {
            setInput(finalResult);
          }
        } else {
          stopWebSpeech();
          setPartialText('');
        }
        return;
      }

      const ok = await requestMicrophonePermission();
      if (!ok) {
        alert('Debes conceder permisos de micrófono para poder transcribir.');
        return;
      }

      setIsListening(true);
      setPartialText('');

      if (Capacitor.isNativePlatform()) {
        await startRecording();
        setPartialText('Grabando...');
      } else {
        startWebSpeech(
          (text) => setPartialText(text),
          (text) => {
            setIsListening(false);
            setPartialText('');
            if (text.trim()) setInput(text);
          }
        );
      }
    } catch (err) {
      console.error('[Whisper] Critical start failure:', err);
      setIsListening(false);
      setPartialText('');
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // ORCHESTRATE — loop cíclico de tools contra el ERP
  // ──────────────────────────────────────────────────────────────────────────
  const handleSubmit = async (userInput: string) => {
    // FIX-04: Double guard — state + ref
    if (!userInput.trim() || isRunning || isRunningRef.current) return;
    isRunningRef.current = true;

    console.log('🚀 ORQUESTADOR: handleSubmit llamado con:', userInput);

    setIsRunning(true);
    setContext(null);
    setLiveSteps([]);
    setCurrentTool(undefined);

    const modelEndpoint = import.meta.env.VITE_MODEL_ENDPOINT ?? 'http://localhost:8080/completion';
    const erpBaseUrl = import.meta.env.VITE_ERP_BASE_URL ?? '';

    console.log('📡 ORQUESTADOR: modelEndpoint=', modelEndpoint);
    console.log('📡 ORQUESTADOR: erpBaseUrl=', erpBaseUrl);

    try {
      const result = await orchestrate(userInput, {
        modelEndpoint,
        erpBaseUrl,
        maxSteps: 30,
        onStep: (step) => {
          console.log('🔧 ORQUESTADOR: Step ejecutado:', step);
          setLiveSteps(prev => [...prev, step]);
          setCurrentTool(step.tool);
        },
      });

      console.log('✅ ORQUESTADOR: Resultado final:', result);

      setContext(result);
      setHistory(prev => [{ id: Date.now(), text: userInput, date: 'Ahora' }, ...prev.slice(0, 19)]);
    } catch (err) {
      console.error('❌ ORQUESTADOR: Error fatal:', err);
    } finally {
      // FIX-04: Always reset both guards
      setCurrentTool(undefined);
      setIsRunning(false);
      setInput('');
      isRunningRef.current = false;
    }
  };

  /*aqui termina el manejo de la IA*/

  return (
    <div className="flex flex-col h-full bg-slate-50">

      {/* TASK-06: Header limpio — solo título y subtítulo */}
      <header className="px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Aura AI</h1>
            <p className="text-sm text-slate-500 mt-0.5">ERP con inferencia local estructurada</p>
          </div>
        </div>
      </header>

      {/* TASK-08: UI del orquestador — input + mic + send + steps + history */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

        <div className="relative">
          <textarea
            id="ai-prompt-input"
            value={input || partialText}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(input); } }}
            placeholder="Escribe o habla una orden… ej: Vende 5 coca colas a reyes"
            disabled={isRunning}
            className={cn(
              'w-full h-32 p-4 pr-28 bg-white border rounded-2xl shadow-sm outline-none transition-all resize-none text-base',
              'border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent'
            )}
          />
          <div className="absolute bottom-4 right-4 flex items-center gap-2">
            <AudioInput
              onTranscriptReady={(text) => { setInput(text); handleSubmit(text); }}
              disabled={isRunning}
            />
            <button
              id="btn-send-ai"
              onClick={() => handleSubmit(input)}
              disabled={isRunning || !input.trim()}
              className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 transition-all flex items-center justify-center"
            >
              {isRunning ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
            </button>
          </div>
        </div>

        <ToolStepsDisplay
          steps={liveSteps}
          isRunning={isRunning}
          finalMessage={context?.finalMessage}
          currentTool={currentTool}
        />

        {/* ── AI Result card ─────────────────────────────────────────────────── */}
        <AnimatePresence>
          {context && !isRunning && context.steps.length > 0 && (() => {
            const lastStep = context.steps[context.steps.length - 1];
            const di = lastStep.dispatchInfo;
            const displayJson = di?.aiJson ?? { route: lastStep.tool, ...lastStep.params };
            return (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
              className="bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden"
            >
              <div className="px-4 py-3 bg-slate-900 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Terminal size={14} className="text-blue-400" />
                  <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">
                    ✦ ORQUESTADOR · route: {String(displayJson.route ?? lastStep.tool)}
                  </span>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => copyToClipboard(displayJson)} title="Copiar JSON" className="p-1.5 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors">
                    <Copy size={13} />
                  </button>
                  <button
                    onClick={clearResult}
                    title="Descartar"
                    className="p-1.5 hover:bg-slate-800 rounded text-slate-400 hover:text-red-400 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <pre className="px-5 py-4 bg-slate-950 font-mono text-xs text-green-400 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-56">
                {JSON.stringify(displayJson, null, 2)}
              </pre>

              <AnimatePresence>
                {lastStep.error ? (
                  <motion.div
                    key="banner-error"
                    initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="px-4 py-2.5 flex items-center gap-2 text-sm font-medium bg-red-50 text-red-700"
                  >
                    <XCircle size={16} className="shrink-0" />
                    <span className="truncate">{lastStep.error}</span>
                  </motion.div>
                ) : (
                  <motion.div
                    key="banner-success"
                    initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className="px-4 py-2.5 flex items-center gap-2 text-sm font-medium bg-emerald-50 text-emerald-700"
                  >
                    <CheckCircle2 size={16} className="shrink-0" />
                    <span className="truncate">Orden ejecutada correctamente</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="p-3 border-t border-slate-800 flex gap-2">
                <button
                  onClick={() => {
                    navigate('/json-preview', { state: { json: displayJson } })
                  }}
                  className="w-full py-3 bg-slate-800 text-slate-200 rounded-xl font-semibold hover:bg-slate-700 transition-all flex items-center justify-center gap-2 text-sm"
                >
                  <Save size={15} /> Ver completo
                </button>
              </div>
            </motion.div>
            );
          })()}
        </AnimatePresence>

        {/* ── Log panel (ERP Request + Response) ─────────────────── */}
        <AnimatePresence>
          {context && !isRunning && context.steps.length > 0 && (() => {
            const lastStep = context.steps[context.steps.length - 1];
            const di = lastStep.dispatchInfo;
            const isOk = !lastStep.error;
            return (
            <motion.div
              key="log"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-700"
            >
              <button
                onClick={() => setShowLog(s => !s)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-slate-800 transition-colors text-left"
              >
                <div className="flex items-center gap-2">
                  <FileJson size={13} className={isOk ? 'text-emerald-400' : 'text-red-400'} />
                  <span className="text-xs font-mono uppercase tracking-widest text-slate-400">
                    Métricas de Ejecución — {isOk ? '✓ Ok' : '✗ Error'}
                  </span>
                </div>
                <ChevronDown size={13} className={`text-slate-500 transition-transform ${showLog ? 'rotate-180' : ''}`} />
              </button>

              {showLog && (
                <div className="px-4 pb-4 space-y-3">

                  {/* ── ERP Request ── */}
                  {di && (
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Carga al Backend ERP</p>
                      <div className="flex gap-2 text-xs font-mono mb-1.5 flex-wrap items-center">
                        <span className="bg-blue-900 text-blue-300 px-2 py-0.5 rounded">{di.method}</span>
                        <span className="text-slate-300">{di.endpoint}</span>
                      </div>
                      <pre className="text-xs font-mono text-green-400 bg-slate-950 p-3 rounded-xl border border-slate-800 overflow-x-auto whitespace-pre-wrap max-h-44">
                        {JSON.stringify(di.payload, null, 2)}
                      </pre>
                    </div>
                  )}

                  {/* ── ERP Response ── */}
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Respuesta del Servidor Core</p>
                    <pre className="text-xs font-mono bg-slate-950 p-3 rounded-xl border border-slate-800 overflow-x-auto whitespace-pre-wrap max-h-44 text-slate-300">
                      {JSON.stringify(lastStep.result || { error: lastStep.error }, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </motion.div>
            );
          })()}
        </AnimatePresence>

        <div className="space-y-2">
          <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Historial de Comandos</h2>
          {history.map(item => (
            <button
              key={item.id}
              onClick={() => setInput(item.text)}
              className="w-full p-3.5 bg-white border border-slate-200 rounded-xl shadow-sm flex justify-between items-start hover:bg-slate-50 transition-all text-left"
            >
              <p className="font-medium text-slate-800 text-sm truncate">{item.text}</p>
              <span className="text-[10px] text-slate-400 shrink-0 ml-3 mt-0.5">{item.date}</span>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}