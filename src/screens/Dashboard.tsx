import { useState, useEffect } from 'react';
import {
  Users, Package, ShoppingBag, ShoppingCart,
  Brain, Sparkles, ChevronRight, Wifi, WifiOff,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { API_BASE, healthCheck } from '../services/erpApi';

const QUICK_CARDS = [
  { icon: Users,       label: 'Clientes',   path: '/customers',  from: 'from-indigo-500', to: 'to-purple-500' },
  { icon: Package,     label: 'Inventario', path: '/inventory',  from: 'from-blue-500',   to: 'to-cyan-500'   },
  { icon: ShoppingBag, label: 'Compras',    path: '/purchases',  from: 'from-orange-500', to: 'to-amber-500'  },
  { icon: ShoppingCart,label: 'Ventas',     path: '/sales',      from: 'from-emerald-500',to: 'to-teal-500'   },
];

export function Dashboard() {
  const navigate = useNavigate();
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  useEffect(() => {
    healthCheck().then(setBackendOnline);
    const interval = setInterval(() => healthCheck().then(setBackendOnline), 15_000);
    return () => clearInterval(interval);
  }, []);

  const statusColor =
    backendOnline === null ? 'bg-slate-400 animate-pulse' :
    backendOnline          ? 'bg-emerald-500'             :
                             'bg-red-500';
  const statusLabel =
    backendOnline === null ? 'Verificando...' :
    backendOnline          ? 'ERP Online'     :
                             'ERP Offline';

  return (
    <div className="flex flex-col min-h-full bg-slate-50">

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <header className="px-6 pt-10 pb-6 bg-white border-b border-slate-100">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-1">Aura ERP</p>
            <h1 className="text-2xl font-bold text-slate-900 leading-tight">Dashboard</h1>
          </div>

          {/* Backend status pill */}
          <button
            onClick={() => healthCheck().then(setBackendOnline)}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-full transition-colors"
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${statusColor}`} />
            <span className="text-xs font-medium text-slate-600 flex items-center gap-1">
              {backendOnline ? <Wifi size={11} /> : <WifiOff size={11} />}
              {statusLabel}
            </span>
          </button>
        </div>
      </header>

      <div className="flex-1 px-6 py-6 space-y-6">

        {/* ── AI Hero section ─────────────────────────────────────────────── */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 via-indigo-600 to-blue-600 p-6 shadow-lg shadow-indigo-200">
          {/* Decorative blobs */}
          <div className="absolute -top-8 -right-8 w-36 h-36 bg-white/10 rounded-full blur-2xl" />
          <div className="absolute -bottom-6 -left-6 w-28 h-28 bg-white/5 rounded-full blur-xl" />

          <div className="relative z-10 space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
                <Brain size={18} className="text-white" />
              </div>
              <div>
                <p className="text-white/70 text-xs font-semibold uppercase tracking-widest">Inteligencia Artificial</p>
                <p className="text-white font-bold text-base leading-tight">Aura AI Assistant</p>
              </div>
            </div>

            <p className="text-white/80 text-sm leading-relaxed">
              Habla o escribe en lenguaje natural para crear clientes, registrar ventas y gestionar el inventario.
            </p>

            <button
              id="btn-nueva-accion-ia"
              onClick={() => navigate('/ai')}
              className="w-full flex items-center justify-center gap-2 py-3.5 px-6 bg-white text-indigo-700 font-bold rounded-2xl shadow-sm hover:bg-indigo-50 active:scale-95 transition-all text-sm"
            >
              <Sparkles size={16} />
              Nueva Acción con IA
            </button>
          </div>
        </section>

        {/* ── Quick access cards ───────────────────────────────────────────── */}
        <section>
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Acceso Rápido</h2>
          <div className="grid grid-cols-2 gap-3">
            {QUICK_CARDS.map(({ icon: Icon, label, path, from, to }) => (
              <button
                key={path}
                id={`quick-${label.toLowerCase()}`}
                onClick={() => navigate(path)}
                className="group flex items-center justify-between p-4 bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${from} ${to} flex items-center justify-center shadow-sm`}>
                    <Icon size={16} className="text-white" />
                  </div>
                  <span className="text-sm font-semibold text-slate-700">{label}</span>
                </div>
                <ChevronRight size={14} className="text-slate-300 group-hover:text-slate-500 transition-colors" />
              </button>
            ))}
          </div>
        </section>

        {/* ── API info strip ───────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 px-4 py-3 bg-slate-100 rounded-xl">
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusColor}`} />
          <p className="text-xs text-slate-500 font-mono truncate">{API_BASE}</p>
        </div>

      </div>
    </div>
  );
}
