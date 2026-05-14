import { ArrowLeft, Box } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function Inventory() {
  const navigate = useNavigate();
  return (
    <div className="p-6">
      <button onClick={() => navigate('/')} className="mb-4 flex items-center gap-2 text-slate-500"><ArrowLeft size={20} /> Volver</button>
      <h1 className="text-2xl font-bold flex items-center gap-2"><Box className="text-blue-500" /> Inventario</h1>
      <p className="text-slate-500">Módulo de control de stock.</p>
      <div className="mt-8 space-y-4">
        {['Coca Cola', 'Agua Mineral', 'Sprite'].map((p, i) => (
          <div key={i} className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm flex justify-between items-center">
             <div className="space-y-1">
               <h3 className="font-bold">{p}</h3>
               <p className="text-xs text-slate-400">Categoría: Bebidas</p>
             </div>
             <div className="text-right">
                <p className="font-mono text-blue-600 font-bold">120 u</p>
                <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">En Stock</p>
             </div>
          </div>
        ))}
      </div>
    </div>
  );
}
