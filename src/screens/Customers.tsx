import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Users, Brain, Search, ChevronRight, RefreshCw, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { clientesApi, type Cliente } from '../services/erpApi';

// ─── Mock fallback ────────────────────────────────────────────────────────────
const MOCK_CLIENTES: Cliente[] = [
  { id: 1, nombre: 'Juan Pérez',     email: 'juan@empresa.com',   telefono: '0414-1234567', direccion: 'Caracas, VE',   created_at: '2026-05-01T00:00:00' },
  { id: 2, nombre: 'María González', email: 'maria@corp.com',      telefono: '0424-9876543', direccion: 'Maracaibo, VE', created_at: '2026-05-02T00:00:00' },
  { id: 3, nombre: 'Carlos R.',      email: 'carlos@biz.net',      telefono: '0412-5556667', direccion: 'Valencia, VE',  created_at: '2026-05-03T00:00:00' },
  { id: 4, nombre: 'Ana Martínez',   email: 'ana@demo.org',        telefono: '0416-1122334', direccion: 'Barquisimeto',  created_at: '2026-05-04T00:00:00' },
  { id: 5, nombre: 'Pedro Sánchez',  email: 'pedro@sample.io',     telefono: '0426-9998887', direccion: 'Mérida, VE',    created_at: '2026-05-05T00:00:00' },
];

export function Customers() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState<Cliente[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [search, setSearch]       = useState('');
  const [useMock, setUseMock]     = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await clientesApi.list();
      if (res.success && Array.isArray(res.data)) {
        setCustomers(res.data);
        setUseMock(false);
      } else {
        throw new Error(res.message);
      }
    } catch (err: any) {
      setCustomers(MOCK_CLIENTES);
      setUseMock(true);
      setError(`Demo: ${err?.message ?? 'backend no disponible'}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = customers.filter(c =>
    c.nombre.toLowerCase().includes(search.toLowerCase()) ||
    c.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      {/* Header */}
      <header className="px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <button onClick={() => navigate('/')} className="mb-3 flex items-center gap-1.5 text-slate-400 hover:text-slate-600 transition-colors text-sm">
          <ArrowLeft size={16} /> Inicio
        </button>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center">
              <Users size={20} className="text-indigo-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Clientes</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Cargando...' : `${filtered.length} registro${filtered.length !== 1 ? 's' : ''}`}
                {useMock && <span className="ml-1 text-amber-500">(demo)</span>}
              </p>
            </div>
          </div>
          <button onClick={load} disabled={loading} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors disabled:opacity-40">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Search */}
        <div className="mt-4 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nombre o email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-slate-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-400 transition-all"
          />
        </div>

        {error && (
          <div className="mt-2 flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
            <AlertCircle size={12} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </header>

      {/* Column headers */}
      <div className="grid grid-cols-[1fr_auto_16px] px-6 py-2 bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider gap-4">
        <span>Nombre / Email</span>
        <span>Teléfono</span>
        <span />
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          [...Array(5)].map((_, i) => (
            <div key={i} className="px-6 py-4 animate-pulse flex justify-between items-center gap-4">
              <div className="flex-1 space-y-2">
                <div className="h-4 w-36 bg-slate-200 rounded" />
                <div className="h-3 w-48 bg-slate-100 rounded" />
              </div>
              <div className="h-4 w-28 bg-slate-200 rounded" />
            </div>
          ))
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <Users size={40} className="mb-3 opacity-30" />
            <p className="text-sm">No se encontraron clientes</p>
          </div>
        ) : (
          filtered.map(c => (
            <div key={c.id} className="grid grid-cols-[1fr_auto_16px] px-6 py-4 bg-white hover:bg-indigo-50/40 transition-colors items-center gap-4">
              <div>
                <p className="font-semibold text-slate-800 text-sm">{c.nombre}</p>
                <p className="text-xs text-slate-400 mt-0.5 truncate">{c.email}</p>
                {c.direccion && <p className="text-xs text-slate-300 mt-0.5 truncate">{c.direccion}</p>}
              </div>
              <span className="font-mono text-xs bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-lg border border-indigo-100 whitespace-nowrap">
                {c.telefono ?? '—'}
              </span>
              <ChevronRight size={14} className="text-slate-300" />
            </div>
          ))
        )}
      </div>

      {/* FAB → AI */}
      <button
        onClick={() => navigate('/ai')}
        title="Asistente IA"
        className="fixed bottom-24 right-5 w-14 h-14 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-full shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-transform z-50"
      >
        <Brain size={22} />
      </button>
    </div>
  );
}
