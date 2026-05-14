import { Home, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function Customers() {
  const navigate = useNavigate();
  return (
    <div className="p-6">
      <button onClick={() => navigate('/')} className="mb-4 flex items-center gap-2 text-slate-500"><ArrowLeft size={20} /> Volver</button>
      <h1 className="text-2xl font-bold">Clientes</h1>
      <p className="text-slate-500">Módulo de gestión de clientes.</p>
      <div className="mt-8 space-y-4">
        {[1,2,3].map(i => (
          <div key={i} className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
             <h3 className="font-bold">Cliente {i}</h3>
             <p className="text-sm text-slate-500 text-mono uppercase tracking-tighter">ID-CLIENTE-00{i}</p>
          </div>
        ))}
      </div>
      <button 
        onClick={() => navigate('/ai')}
        className="fixed bottom-24 right-6 w-14 h-14 bg-blue-600 text-white rounded-full shadow-lg flex items-center justify-center hover:bg-blue-700 active:scale-95 transition-all"
      >
        <PlusIcon />
      </button>
    </div>
  );
}

function PlusIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
}
