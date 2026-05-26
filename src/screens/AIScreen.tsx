import { useState, useEffect, useRef } from 'react';
import {
  Mic, Send, Copy, Save, Trash2, Terminal,
  FileJson, ChevronDown, CheckCircle2, XCircle, Wifi, WifiOff,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { useNavigate } from 'react-router-dom';
import { dispatchAiCommand, type APIResponse } from '../services/erpApi';
import {
  llamaInfer, llamaHealthCheck, LLAMA_BASE,
} from '../services/llamaCppService';

// ─── Types ────────────────────────────────────────────────────────────────────
interface LogEntry {
  /** Texto bruto devuelto por llama.cpp antes del parse */
  rawLlm?: string;
  endpoint: string;
  method: string;
  payload: object;
  response: APIResponse<unknown>;
  ts: string;
}

interface HistoryItem {
  id: number;
  text: string;
  result: Record<string, any>;
  date: string;
}

// ─── Fallback parser (sólo si llama.cpp no está disponible) ──────────────────
function fallbackParse(text: string): Record<string, any> {
  const lower = text.toLowerCase();
  const qtyMatch = lower.match(/(\d+)/);
  const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 1;

  if (lower.match(/agregar|añadir|inventario/)) {
    const m = text.match(/(?:agregar|añadir)\s+(?:\d+\s+)?(.+?)(?:\s+al|\s+en|$)/i);
    return { route: 'add_product', nombre: m?.[1]?.trim() ?? 'Producto', precio: 1, stock: qty, categoria: 'General' };
  }
  if (lower.match(/cliente|registrar cliente|nuevo cliente/)) {
    const m = text.match(/(?:cliente|nuevo cliente|crear cliente)\s+([A-ZÁ-Ú][^\d,\.]+)/i);
    const nombre = m?.[1]?.trim() ?? 'Cliente Nuevo';
    return { route: 'create_customer', nombre, email: `${nombre.toLowerCase().replace(/\s+/g, '.')}@erp.local` };
  }
  if (lower.match(/venta|vender|factura/)) {
    return { route: 'create_sale', cliente_id: 1, productos: [{ producto_id: 1, cantidad: qty }] };
  }
  if (lower.match(/compra|proveedor|orden de compra/)) {
    const m = text.match(/(?:proveedor|compra a?)\s+([A-ZÁ-Ú][^,\.]+)/i);
    return { route: 'create_purchase', proveedor: m?.[1]?.trim() ?? 'Proveedor', productos: [{ producto_id: 1, cantidad: qty, precio_unitario: 1 }] };
  }
  return { route: 'unknown', data: text };
}

// ═══════════════════════════════════════════════════════════════════════════════
export function AIScreen() {
  const navigate = useNavigate();
  const abortRef = useRef<AbortController | null>(null);

  // ── State ──────────────────────────────────────────────────────────────────
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [isSending, setIsSending] = useState(false);
  //Persistencia del ultimo resultado
  const [result, setResult] = useState<Record<string, any> | null>(() => {
    const saved = localStorage.getItem('ai_last_result');
    return saved ? JSON.parse(saved) : null;
  });
  const [rawLlmText, setRawLlmText] = useState<string | null>(null);  // texto crudo del LLM
  const [isListening, setIsListening] = useState(false);
  const [log, setLog] = useState<LogEntry | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [sendResult, setSendResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // llama.cpp server status
  const [llamaOnline, setLlamaOnline] = useState<boolean | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);
  const [thinkingMsg, setThinkingMsg] = useState('Procesando...');

  // Grammar (opcional — se carga desde /erp_grammar.gbnf)
  const grammarRef = useRef<string | undefined>(undefined);

  const [history, setHistory] = useState<HistoryItem[]>([
    { id: 1, text: 'Agregar 20 Coca Cola al inventario a 3.50', result: { route: 'add_product', nombre: 'Coca Cola', stock: 20, precio: 3.50 }, date: 'Hace 5 min' },
    { id: 2, text: 'Nuevo cliente María González', result: { route: 'create_customer', nombre: 'María González' }, date: 'Hace 10 min' },
  ]);

  // Hook para guardar el resultado en localStorage
  useEffect(() => {
    if (result) {
      localStorage.setItem('ai_last_result', JSON.stringify(result));
    } else {
      localStorage.removeItem('ai_last_result');
    }
  }, [result]);

  const copyToClipboard = async () => {
    if (!result) return;
    const text = JSON.stringify(result, null, 2);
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

  // ── Inicialización: health check + grammar ────────────────────────────────
  useEffect(() => {
    // Check inicial a la infraestructura nativa
    llamaHealthCheck().then(ok => {
      setLlamaOnline(ok);
      if (!ok) console.warn('[AIScreen] llama-server offline → se usará fallback regex');
    });

    // Cargar grammar GBNF local para inyección en el motor real
    fetch('/erp_grammar.gbnf')
      .then(r => r.ok ? r.text() : Promise.reject())
      .then(g => { grammarRef.current = g; console.info('[AIScreen] Grammar GBNF cargada'); })
      .catch(() => { console.warn('[AIScreen] No se pudo mapear la gramática GBNF externa'); });

    return () => { abortRef.current?.abort(); };
  }, []);

  // ── Inferencia LLM → resultado JSON ───────────────────────────────────────
  const handleSend = async () => {
    if (!input.trim() || isThinking) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userText = input.trim();
    setInput('');
    setIsThinking(true);
    setResult(null);
    setRawLlmText(null);
    setSendResult(null);
    setLog(null);
    setUsedFallback(false);

    let aiResult: Record<string, any>;

    if (llamaOnline) {
      try {
        setThinkingMsg('Invocando inferencia en QWEN 2.5 local...');

        // 1. Invocar el puente del servicio de C++ pasándole el prompt formateado y la gramática
        const responseData = await llamaInfer(userText, grammarRef.current, controller.signal);

        // Guardar la respuesta cruda en texto para el panel de logs de depuración
        setRawLlmText(JSON.stringify(responseData, null, 2));

        // 2. Extraer el contenido textual estructurado por la gramática
        if (responseData && responseData.content) {
          try {
            // El motor forzado por GBNF retorna el JSON válido en formato String dentro de 'content'
            aiResult = JSON.parse(responseData.content.trim());
          } catch (jsonErr) {
            console.error('[AIScreen] Falló el parseo del contenido estructurado de la IA:', jsonErr);
            aiResult = responseData; // Fallback al objeto base si ya venía parseado por el puente
          }
        } else {
          aiResult = responseData;
        }

      } catch (err: any) {
        if (err?.name === 'AbortError') { setIsThinking(false); return; }

        console.error('[llama.cpp]', err);
        setLlamaOnline(false);
        setUsedFallback(true);
        setThinkingMsg('Motor nativo no respondió → Ejecutando pipeline de contingencia...');
        await new Promise(r => setTimeout(r, 600));
        aiResult = fallbackParse(userText);
      }
    } else {
      setThinkingMsg('Modo contingencia (Motor local fuera de línea)...');
      await new Promise(r => setTimeout(r, 800));
      aiResult = fallbackParse(userText);
      setUsedFallback(true);
    }

    setResult(aiResult);
    setIsThinking(false);
    setHistory(prev => [{ id: Date.now(), text: userText, result: aiResult, date: 'Ahora' }, ...prev.slice(0, 19)]);
  };

  // ── Dispatch: JSON → ERP backend ──────────────────────────────────────────
  const sendToBackend = async () => {
    if (!result || isSending) return;
    setIsSending(true);
    setSendResult(null);

    try {
      const { endpoint, method, payload, response } = await dispatchAiCommand(result);

      const entry: LogEntry = {
        rawLlm: rawLlmText ?? undefined,
        endpoint,
        method,
        payload,
        response,
        ts: new Date().toLocaleTimeString('es-VE'),
      };
      setLog(entry);
      setShowLog(true);

      if (response.success) {
        setSendResult({ ok: true, msg: response.message });
        setTimeout(() => { setResult(null); setRawLlmText(null); }, 2000);
      } else {
        setSendResult({ ok: false, msg: response.message ?? 'Error devuelto por el servidor ERP' });
      }
    } catch (err: any) {
      const entry: LogEntry = {
        rawLlm: rawLlmText ?? undefined,
        endpoint: '?',
        method: 'POST',
        payload: result,
        response: { success: false, message: err.message, data: null },
        ts: new Date().toLocaleTimeString('es-VE'),
      };
      setLog(entry);
      setShowLog(true);
      setSendResult({ ok: false, msg: err.message });
    } finally {
      setIsSending(false);
    }
  };

  // ── Speech recognition ────────────────────────────────────────────────────
  const handleSpeech = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert('El WebView del dispositivo no soporta reconocimiento de voz nativo por Web API.'); return; }
    const recognition = new SR();
    recognition.lang = 'es-ES';
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (e: any) => {
      const transcript = e.results[0][0].transcript;
      setInput(transcript);
      setIsListening(false);
    };
    recognition.onerror = () => { setIsListening(false); alert('Error al capturar el flujo de audio'); };
    recognition.start();
  };

  const llamaStatusColor = llamaOnline === null ? 'bg-slate-400 animate-pulse' : llamaOnline ? 'bg-emerald-500' : 'bg-red-500';
  const llamaStatusLabel = llamaOnline === null ? 'Escaneando...' : llamaOnline ? 'Motor Real Activo' : 'Motor Inactivo (Fallback)';

  return (
    <div className="flex flex-col h-full bg-slate-50">

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header className="px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Aura AI</h1>
            <p className="text-sm text-slate-500 mt-0.5">ERP con inferencia local estructurada</p>
          </div>

          <button
            onClick={() => llamaHealthCheck().then(setLlamaOnline)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${llamaStatusColor}`} />
            <span className="text-xs font-mono text-slate-600 flex items-center gap-1">
              {llamaOnline ? <Wifi size={10} /> : <WifiOff size={10} />}
              {llamaStatusLabel}
            </span>
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2 text-[10px] font-mono text-slate-400 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100">
          <Terminal size={10} className="shrink-0" />
          <span className="truncate">{LLAMA_BASE}/completion</span>
          {usedFallback && (
            <span className="ml-auto shrink-0 text-amber-500 font-semibold">RegEx Fallback</span>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

        {/* ── Input ────────────────────────────────────────────────────────── */}
        <div className="relative">
          <textarea
            id="ai-prompt-input"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder={
              llamaOnline === null ? 'Sincronizando con el servicio nativo...' :
                llamaOnline ? "Ej: 'Vende 3 Coca Cola a Juan' o 'Registra al cliente Pedro Ramos'" :
                  "Modo contingencia activo — Ej: 'Agregar 10 Coca Cola' o 'Venta cliente 1'"
            }
            disabled={isThinking}
            className={cn(
              'w-full h-32 p-4 pr-28 bg-white border rounded-2xl shadow-sm outline-none transition-all resize-none text-base',
              isThinking
                ? 'border-blue-200 bg-blue-50/30'
                : 'border-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent'
            )}
          />
          <div className="absolute bottom-4 right-4 flex gap-2">
            <button
              onClick={handleSpeech}
              disabled={isThinking}
              className={cn('p-3 rounded-full transition-all disabled:opacity-40',
                isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              )}
            >
              <Mic size={20} />
            </button>
            <button
              id="btn-send-ai"
              onClick={handleSend}
              disabled={isThinking || !input.trim()}
              className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 transition-all"
            >
              <Send size={20} />
            </button>
          </div>
        </div>

        {/* ── Thinking indicator ────────────────────────────────────────────── */}
        <AnimatePresence>
          {isThinking && (
            <motion.div
              key="thinking"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="flex items-center gap-3 p-4 bg-blue-50 rounded-xl border border-blue-100"
            >
              <div className="flex gap-1">
                {[0, 1, 2].map(i => (
                  <motion.div
                    key={i}
                    animate={{ scale: [1, 1.5, 1], opacity: [0.4, 1, 0.4] }}
                    transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.25 }}
                    className="w-2 h-2 bg-blue-600 rounded-full"
                  />
                ))}
              </div>
              <span className="text-blue-700 font-medium text-sm">{thinkingMsg}</span>
              <button
                onClick={() => { abortRef.current?.abort(); setIsThinking(false); }}
                className="ml-auto text-xs text-blue-400 hover:text-blue-700 underline"
              >
                Cancelar
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── AI Result card ─────────────────────────────────────────────────── */}
        <AnimatePresence>
          {result && !isThinking && (
            <motion.div
              key="result"
              initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
              className="bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden"
            >
              <div className="px-4 py-3 bg-slate-900 flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Terminal size={14} className="text-blue-400" />
                  <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">
                    {usedFallback ? '⚠ Fallback' : '✦ QWEN 2.5 NATIVO'} · route: {result.route}
                  </span>
                </div>
                <div className="flex gap-1">
                  <button onClick={copyToClipboard} title="Copiar JSON" className="p-1.5 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition-colors">
                    <Copy size={13} />
                  </button>
                  <button
                    onClick={() => { setResult(null); setRawLlmText(null); setLog(null); setSendResult(null); }}
                    title="Descartar"
                    className="p-1.5 hover:bg-slate-800 rounded text-slate-400 hover:text-red-400 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <pre className="px-5 py-4 bg-slate-950 font-mono text-xs text-green-400 overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-56">
                {JSON.stringify(result, null, 2)}
              </pre>

              <AnimatePresence>
                {sendResult && (
                  <motion.div
                    key="banner"
                    initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                    className={cn('px-4 py-2.5 flex items-center gap-2 text-sm font-medium',
                      sendResult.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                    )}
                  >
                    {sendResult.ok ? <CheckCircle2 size={16} className="shrink-0" /> : <XCircle size={16} className="shrink-0" />}
                    <span className="truncate">{sendResult.msg}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="p-3 border-t border-slate-800 flex gap-2">
                <button
                  onClick={() => {
                    localStorage.setItem('ai_last_result', JSON.stringify(result));
                    navigate('/json-preview', { state: { json: result } })
                  }}
                  className="flex-1 py-3 bg-slate-800 text-slate-200 rounded-xl font-semibold hover:bg-slate-700 transition-all flex items-center justify-center gap-2 text-sm"
                >
                  <Save size={15} /> Ver completo
                </button>
                <button
                  id="btn-enviar-erp"
                  onClick={sendToBackend}
                  disabled={isSending || result.route === 'unknown'}
                  className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50 transition-all text-sm flex items-center justify-center gap-2"
                >
                  {isSending
                    ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Sincronizando...</>
                    : 'Ejecutar en ERP'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ── Log panel (Request LLM + Request/Response ERP) ─────────────────── */}
        <AnimatePresence>
          {log && (
            <motion.div
              key="log"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-slate-900 rounded-2xl overflow-hidden border border-slate-700"
            >
              {/* Cabecera del log (Este sí es un botón para colapsar/expandir) */}
              <button
                onClick={() => setShowLog(s => !s)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-slate-800 transition-colors text-left"
              >
                <div className="flex items-center gap-2">
                  <FileJson size={13} className={log.response.success ? 'text-emerald-400' : 'text-red-400'} />
                  <span className="text-xs font-mono uppercase tracking-widest text-slate-400">
                    Métricas de Inferencia {log.ts} — {log.response.success ? '✓ Ok' : '✗ Error'}
                  </span>
                </div>
                <ChevronDown size={13} className={`text-slate-500 transition-transform ${showLog ? 'rotate-180' : ''}`} />
              </button>

              {/* Cuerpo del log condicional */}
              {showLog && (
                <div className="px-4 pb-4 space-y-3">

                  {/* ── LLM Raw output ── */}
                  {log.rawLlm && (
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">
                        Respuesta Completa API Llama-Server → {LLAMA_BASE}/completion
                      </p>
                      <pre className="text-xs font-mono text-cyan-400 bg-slate-950 p-3 rounded-xl border border-slate-800 overflow-x-auto whitespace-pre-wrap max-h-40">
                        {log.rawLlm}
                      </pre>
                    </div>
                  )}

                  {/* ── ERP Request ── */}
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Carga al Backend ERP</p>
                    <div className="flex gap-2 text-xs font-mono mb-1.5 flex-wrap items-center">
                      <span className="bg-blue-900 text-blue-300 px-2 py-0.5 rounded">{log.method}</span>
                      <span className="text-slate-300">http://localhost:8000/api{log.endpoint}</span>
                    </div>
                    <pre className="text-xs font-mono text-green-400 bg-slate-950 p-3 rounded-xl border border-slate-800 overflow-x-auto whitespace-pre-wrap max-h-44">
                      {JSON.stringify(log.payload, null, 2)}
                    </pre>
                  </div>

                  {/* ── ERP Response ── */}
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Respuesta del Servidor Core</p>
                    <pre className="text-xs font-mono bg-slate-950 p-3 rounded-xl border border-slate-800 overflow-x-auto whitespace-pre-wrap max-h-44 text-slate-300">
                      {JSON.stringify(log.response, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </motion.div> // <-- Corregido aquí: Ahora cierra la tarjeta contenedora correctamente
          )}
        </AnimatePresence>
        {/* ── History ──────────────────────────────────────────────────────── */}
        <div className="space-y-2">
          <h2 className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Historial de Comandos</h2>
          {history.map(item => (
            <button
              key={item.id}
              onClick={() => setInput(item.text)}
              className="w-full p-3.5 bg-white border border-slate-200 rounded-xl shadow-sm flex justify-between items-start hover:bg-slate-50 transition-all text-left"
            >
              <div className="min-w-0 space-y-1">
                <p className="font-medium text-slate-800 text-sm truncate">{item.text}</p>
                <span className="text-[10px] text-slate-500 font-mono uppercase px-2 py-0.5 bg-slate-100 inline-block rounded">
                  {item.result.route}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 shrink-0 ml-3 mt-0.5">{item.date}</span>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}