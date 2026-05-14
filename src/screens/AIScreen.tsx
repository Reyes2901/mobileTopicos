import { useState, useRef } from 'react';
import { Mic, Send, Copy, Save, Trash2, Check, AlertCircle, Terminal } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { useNavigate } from 'react-router-dom';

export function AIScreen() {
  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [isListening, setIsListening] = useState(false);
  const [history, setHistory] = useState([
    { id: 1, text: 'Agregar 20 Coca Cola', result: { route: 'add_product', name: 'Coca Cola', quantity: 20 }, date: 'Hace 5 min' },
    { id: 2, text: 'Nuevo cliente Juan Perez', result: { route: 'create_customer', name: 'Juan Perez' }, date: 'Hace 10 min' }
  ]);
  const navigate = useNavigate();

  const handleSend = async () => {
    if (!input.trim()) return;
    
    setIsThinking(true);
    // Simulation of local AI processing
    setTimeout(() => {
      let mockResult = {
        route: 'unknown',
        data: input
      };

      if (input.toLowerCase().includes('coca cola')) {
        mockResult = { route: 'add_product', name: 'Coca Cola', quantity: 20 } as any;
      } else if (input.toLowerCase().includes('juan')) {
        mockResult = { route: 'create_customer', name: 'Juan Perez' } as any;
      } else if (input.toLowerCase().includes('venta')) {
        mockResult = { route: 'create_sale', product: 'Agua Sin Gas', quantity: 5, price: 15.5 } as any;
      }

      setResult(mockResult);
      setIsThinking(false);
      setHistory([{ id: Date.now(), text: input, result: mockResult, date: 'Ahora' }, ...history]);
      setInput('');
    }, 1500);
  };

  const handleSpeech = () => {
    setIsListening(!isListening);
    if (!isListening) {
      // Simulate speech to text
      setTimeout(() => {
        setInput('Vender 5 botellas de agua');
        setIsListening(false);
      }, 3000);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Header */}
      <header className="px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <h1 className="text-2xl font-bold text-slate-900">AISTUDIO ERP</h1>
        <p className="text-sm text-slate-500">IA Local: Gemma 2B (GGUF)</p>
      </header>

      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
        {/* Input area */}
        <div className="relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="¿Qué deseas hacer hoy?"
            className="w-full h-32 p-4 bg-white border border-slate-200 rounded-2xl shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all resize-none text-lg"
          />
          <div className="absolute bottom-4 right-4 flex gap-2">
            <button
              onClick={handleSpeech}
              className={cn(
                "p-3 rounded-full transition-all",
                isListening ? "bg-red-500 text-white animate-pulse" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              )}
            >
              <Mic size={20} />
            </button>
            <button
              onClick={handleSend}
              disabled={isThinking || !input}
              className="p-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 transition-all"
            >
              <Send size={20} />
            </button>
          </div>
        </div>

        {/* AI Result */}
        <AnimatePresence>
          {isThinking && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-3 p-4 bg-blue-50 rounded-xl border border-blue-100"
            >
              <div className="flex gap-1">
                {[1, 2, 3].map((i) => (
                  <motion.div
                    key={i}
                    animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
                    transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.2 }}
                    className="w-2 h-2 bg-blue-600 rounded-full"
                  />
                ))}
              </div>
              <span className="text-blue-700 font-medium">IA pensando localmente...</span>
            </motion.div>
          )}

          {result && !isThinking && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden"
            >
              <div className="p-4 bg-slate-900 flex justify-between items-center text-white">
                <div className="flex items-center gap-2">
                  <Terminal size={16} className="text-blue-400" />
                  <span className="text-xs font-mono uppercase tracking-widest text-slate-400">JSON Generated</span>
                </div>
                <div className="flex gap-2">
                  <button className="p-1 hover:bg-slate-800 rounded">
                    <Copy size={14} />
                  </button>
                  <button onClick={() => setResult(null)} className="p-1 hover:bg-slate-800 rounded">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <pre className="p-4 bg-slate-50 font-mono text-sm overflow-x-auto text-blue-900">
                {JSON.stringify(result, null, 2)}
              </pre>
              <div className="p-4 border-t border-slate-100 flex gap-2">
                <button
                  onClick={() => navigate('/json-preview', { state: { json: result } })}
                  className="flex-1 py-3 bg-slate-900 text-white rounded-xl font-semibold hover:bg-slate-800 transition-all flex items-center justify-center gap-2"
                >
                  <Save size={18} />
                  Editar y Guardar
                </button>
                <button
                  onClick={() => alert('Enviado al ERP Python')}
                  className="px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-all"
                >
                  Confirmar
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* History */}
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-widest">Historial Reciente</h2>
          {history.map((item) => (
            <div key={item.id} className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm flex justify-between items-start">
              <div className="space-y-1">
                <p className="font-medium text-slate-800">{item.text}</p>
                <p className="text-xs text-slate-500 font-mono tracking-tighter uppercase px-2 py-0.5 bg-slate-100 inline-block rounded">
                  {item.result.route}
                </p>
              </div>
              <span className="text-[10px] text-slate-400">{item.date}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
