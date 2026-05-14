import { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft, ShoppingCart, Tag, History as HistoryIcon,
  Braces, Brain, FileJson, ChevronDown, RefreshCw, AlertCircle,
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  ventasApi, comprasApi,
  type Venta, type Compra,
} from '../services/erpApi';

// ─── Mocks ────────────────────────────────────────────────────────────────────
const MOCK_SALES: Venta[] = [
  { id: 101, cliente_id: 1, total: 42.50, created_at: '2026-05-14T10:00:00', detalles: [{ id: 1, producto_id: 1, cantidad: 10, precio_unitario: 3.50, subtotal: 35.00 }, { id: 2, producto_id: 3, cantidad: 2, precio_unitario: 3.75, subtotal: 7.50 }] },
  { id: 102, cliente_id: 2, total: 18.90, created_at: '2026-05-13T15:30:00', detalles: [{ id: 3, producto_id: 5, cantidad: 2, precio_unitario: 8.90, subtotal: 17.80 }, { id: 4, producto_id: 2, cantidad: 1, precio_unitario: 1.10, subtotal: 1.10 }] },
  { id: 103, cliente_id: 3, total: 9.00,  created_at: '2026-05-12T08:15:00', detalles: [{ id: 5, producto_id: 3, cantidad: 3, precio_unitario: 3.00, subtotal: 9.00 }] },
];

const MOCK_PURCHASES: Compra[] = [
  { id: 201, proveedor: 'Distribuidora Norte', total: 350.00, created_at: '2026-05-14T09:00:00', detalles: [{ id: 1, producto_id: 1, cantidad: 100, precio_unitario: 3.50, subtotal: 350.00 }] },
  { id: 202, proveedor: 'Alimentos del Sur',   total: 89.00,  created_at: '2026-05-13T11:00:00', detalles: [{ id: 2, producto_id: 5, cantidad: 10,  precio_unitario: 8.90, subtotal: 89.00 }] },
  { id: 203, proveedor: 'Panadería Central',   total: 55.00,  created_at: '2026-05-10T07:30:00', detalles: [{ id: 3, producto_id: 4, cantidad: 20,  precio_unitario: 2.75, subtotal: 55.00 }] },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtDate(iso: string) {
  try { return new Date(iso).toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return iso; }
}

function ItemsDetail({ detalles }: { detalles: Venta['detalles'] | Compra['detalles'] }) {
  if (!detalles?.length) return null;
  return (
    <div className="mt-2 pl-3 border-l-2 border-slate-200 space-y-1">
      {detalles.map((d, i) => (
        <div key={i} className="flex justify-between text-xs text-slate-500">
          <span>Prod.#{d.producto_id} × {d.cantidad} @ ${d.precio_unitario.toFixed(2)}</span>
          <span className="font-mono">${d.subtotal.toFixed(2)}</span>
        </div>
      ))}
    </div>
  );
}

function ErrorBanner({ msg }: { msg: string }) {
  return (
    <div className="mx-6 mt-2 flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
      <AlertCircle size={12} className="mt-0.5 shrink-0" /><span>{msg}</span>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SALES
// ═══════════════════════════════════════════════════════════════════════════════
export function Sales() {
  const navigate = useNavigate();
  const [sales, setSales]     = useState<Venta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [useMock, setUseMock] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await ventasApi.list();
      if (res.success && Array.isArray(res.data)) { setSales(res.data); setUseMock(false); }
      else throw new Error(res.message);
    } catch (e: any) {
      setSales(MOCK_SALES); setUseMock(true);
      setError(`Demo: ${e?.message ?? 'backend no disponible'}`);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const grandTotal = sales.reduce((s, v) => s + v.total, 0);

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      <header className="px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <button onClick={() => navigate('/')} className="mb-3 flex items-center gap-1.5 text-slate-400 hover:text-slate-600 text-sm">
          <ArrowLeft size={16} /> Inicio
        </button>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
              <Tag size={20} className="text-emerald-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Ventas</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Cargando...' : `${sales.length} transacción${sales.length !== 1 ? 'es' : ''}`}
                {useMock && <span className="ml-1 text-amber-500">(demo)</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {!loading && (
              <div className="text-right">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider">Total período</p>
                <p className="font-mono font-bold text-emerald-600 text-sm">${grandTotal.toFixed(2)}</p>
              </div>
            )}
            <button onClick={load} disabled={loading} className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors disabled:opacity-40">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        {error && <ErrorBanner msg={error} />}
      </header>

      {/* Column headers */}
      <div className="grid grid-cols-[1fr_auto_24px] px-6 py-2 bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider gap-4">
        <span>Cliente ID / Fecha</span>
        <span className="text-right">Total</span>
        <span />
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          [...Array(4)].map((_, i) => (
            <div key={i} className="px-6 py-4 animate-pulse space-y-2">
              <div className="flex justify-between">
                <div className="h-4 w-32 bg-slate-200 rounded" />
                <div className="h-4 w-16 bg-slate-200 rounded" />
              </div>
              <div className="h-3 w-20 bg-slate-100 rounded" />
            </div>
          ))
        ) : sales.map(v => (
          <div key={v.id} className="bg-white">
            <button
              onClick={() => setExpanded(expanded === v.id ? null : v.id)}
              className="w-full grid grid-cols-[1fr_auto_24px] px-6 py-4 hover:bg-emerald-50/40 transition-colors items-start gap-4 text-left"
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 text-sm">
                  Venta #{v.id} — Cliente #{v.cliente_id}
                </p>
                <p className="text-xs text-slate-400 mt-0.5 font-mono">{fmtDate(v.created_at)}</p>
                {expanded === v.id && <ItemsDetail detalles={v.detalles} />}
              </div>
              <p className="font-mono font-bold text-emerald-600 text-sm whitespace-nowrap">${v.total.toFixed(2)}</p>
              <ChevronDown size={14} className={`text-slate-400 mt-0.5 transition-transform ${expanded === v.id ? 'rotate-180' : ''}`} />
            </button>
          </div>
        ))}
      </div>

      <button
        onClick={() => navigate('/ai')}
        title="Asistente IA"
        className="fixed bottom-24 right-5 w-14 h-14 bg-gradient-to-br from-emerald-500 to-teal-500 text-white rounded-full shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-transform z-50"
      >
        <Brain size={22} />
      </button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PURCHASES
// ═══════════════════════════════════════════════════════════════════════════════
export function Purchases() {
  const navigate = useNavigate();
  const [purchases, setPurchases] = useState<Compra[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [expanded, setExpanded]   = useState<number | null>(null);
  const [useMock, setUseMock]     = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await comprasApi.list();
      if (res.success && Array.isArray(res.data)) { setPurchases(res.data); setUseMock(false); }
      else throw new Error(res.message);
    } catch (e: any) {
      setPurchases(MOCK_PURCHASES); setUseMock(true);
      setError(`Demo: ${e?.message ?? 'backend no disponible'}`);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const grandTotal = purchases.reduce((s, c) => s + c.total, 0);

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      <header className="px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <button onClick={() => navigate('/')} className="mb-3 flex items-center gap-1.5 text-slate-400 hover:text-slate-600 text-sm">
          <ArrowLeft size={16} /> Inicio
        </button>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center">
              <ShoppingCart size={20} className="text-orange-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Compras</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Cargando...' : `${purchases.length} orden${purchases.length !== 1 ? 'es' : ''}`}
                {useMock && <span className="ml-1 text-amber-500">(demo)</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {!loading && (
              <div className="text-right">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider">Total período</p>
                <p className="font-mono font-bold text-orange-600 text-sm">${grandTotal.toFixed(2)}</p>
              </div>
            )}
            <button onClick={load} disabled={loading} className="p-2 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-colors disabled:opacity-40">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
        {error && <ErrorBanner msg={error} />}
      </header>

      {/* Column headers */}
      <div className="grid grid-cols-[1fr_auto_24px] px-6 py-2 bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider gap-4">
        <span>Proveedor / Fecha</span>
        <span className="text-right">Total</span>
        <span />
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="px-6 py-4 animate-pulse space-y-2">
              <div className="flex justify-between">
                <div className="h-4 w-36 bg-slate-200 rounded" />
                <div className="h-4 w-16 bg-slate-200 rounded" />
              </div>
              <div className="h-3 w-24 bg-slate-100 rounded" />
            </div>
          ))
        ) : purchases.map(c => (
          <div key={c.id} className="bg-white">
            <button
              onClick={() => setExpanded(expanded === c.id ? null : c.id)}
              className="w-full grid grid-cols-[1fr_auto_24px] px-6 py-4 hover:bg-orange-50/40 transition-colors items-start gap-4 text-left"
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 text-sm">{c.proveedor}</p>
                <p className="text-xs text-slate-400 mt-0.5 font-mono">{fmtDate(c.created_at)} · #{c.id}</p>
                {expanded === c.id && <ItemsDetail detalles={c.detalles} />}
              </div>
              <p className="font-mono font-bold text-orange-600 text-sm whitespace-nowrap">${c.total.toFixed(2)}</p>
              <ChevronDown size={14} className={`text-slate-400 mt-0.5 transition-transform ${expanded === c.id ? 'rotate-180' : ''}`} />
            </button>
          </div>
        ))}
      </div>

      <button
        onClick={() => navigate('/ai')}
        title="Asistente IA"
        className="fixed bottom-24 right-5 w-14 h-14 bg-gradient-to-br from-orange-500 to-amber-500 text-white rounded-full shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-transform z-50"
      >
        <Brain size={22} />
      </button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// HISTORY
// ═══════════════════════════════════════════════════════════════════════════════
export function History() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col h-full bg-slate-50">
      <header className="px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <button onClick={() => navigate('/')} className="mb-3 flex items-center gap-1.5 text-slate-400 hover:text-slate-600 text-sm">
          <ArrowLeft size={16} /> Inicio
        </button>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-violet-100 rounded-xl flex items-center justify-center">
            <HistoryIcon size={20} className="text-violet-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Historial</h1>
            <p className="text-xs text-slate-500">Actividad reciente del sistema</p>
          </div>
        </div>
      </header>
      <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-3">
        <HistoryIcon size={40} className="opacity-30" />
        <p className="text-sm">Historial de actividad próximamente</p>
        <button onClick={() => navigate('/sales')} className="text-xs text-violet-500 hover:underline">Ver Ventas</button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// JSON PREVIEW
// ═══════════════════════════════════════════════════════════════════════════════
export function JsonPreview() {
  const navigate = useNavigate();
  const location = useLocation();
  const json = (location.state as any)?.json ?? null;

  return (
    <div className="flex flex-col h-full bg-slate-900">
      <header className="px-6 pt-8 pb-4 bg-slate-800 border-b border-slate-700">
        <button onClick={() => navigate(-1)} className="mb-3 flex items-center gap-1.5 text-slate-400 hover:text-slate-200 text-sm">
          <ArrowLeft size={16} /> Volver
        </button>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-slate-700 rounded-xl flex items-center justify-center">
            <FileJson size={20} className="text-blue-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-100">Preview JSON</h1>
            <p className="text-xs text-slate-400">Payload que se enviará al ERP</p>
          </div>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto p-6">
        {json ? (
          <pre className="font-mono text-sm text-green-400 bg-slate-950 p-4 rounded-xl border border-slate-700 whitespace-pre-wrap break-all leading-relaxed">
            {JSON.stringify(json, null, 2)}
          </pre>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-slate-600 gap-3">
            <Braces size={40} className="opacity-30" />
            <p className="text-sm">Sin datos JSON para previsualizar</p>
            <button onClick={() => navigate('/ai')} className="text-xs text-blue-400 hover:underline">Ir al asistente IA</button>
          </div>
        )}
      </div>
    </div>
  );
}
