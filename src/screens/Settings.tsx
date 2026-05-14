import { ArrowLeft, Cpu, Globe, Database, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function Settings() {
  const navigate = useNavigate();
  return (
    <div className="p-6 h-full bg-slate-50">
      <button onClick={() => navigate('/')} className="mb-4 flex items-center gap-2 text-slate-500"><ArrowLeft size={20} /> Volver</button>
      <h1 className="text-2xl font-bold">Configuración IA</h1>
      
      <div className="mt-8 space-y-6">
        <section className="space-y-4">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">Modelo & Local LLM</h2>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
             <div className="flex justify-between items-center">
               <div className="flex items-center gap-3">
                 <Cpu className="text-blue-500" size={20} />
                 <div>
                   <p className="font-medium">Temperatura</p>
                   <p className="text-xs text-slate-400">0.2 - Creatividad baja</p>
                 </div>
               </div>
               <input type="range" className="w-24" defaultValue={20} />
             </div>
             
             <div className="flex justify-between items-center">
               <div className="flex items-center gap-3">
                 <Globe className="text-blue-500" size={20} />
                 <div>
                   <p className="font-medium">Modelo GGUF</p>
                   <p className="text-xs text-slate-400">Gemma-2-2b-it-Q4_K_M</p>
                 </div>
               </div>
               <span className="px-2 py-1 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded ring-1 ring-emerald-200">CARGADO</span>
             </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">Backend ERP Proxy</h2>
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-4">
             <div className="space-y-1">
               <label className="text-sm font-medium text-slate-600">Endpoint ERP Python</label>
               <input 
                 type="text" 
                 defaultValue="http://192.168.1.10:8000/api"
                 className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono text-slate-500"
               />
             </div>
          </div>
        </section>

        <button className="w-full py-4 bg-red-50 text-red-600 rounded-2xl font-semibold border border-red-100 hover:bg-red-100 transition-all">
          Cerrar Sesión
        </button>
      </div>
    </div>
  );
}
