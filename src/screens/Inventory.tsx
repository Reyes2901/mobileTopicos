import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Package, Brain, Search, AlertTriangle, RefreshCw, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { inventarioApi, type Producto } from '../services/erpApi';

// ─── Mock fallback ────────────────────────────────────────────────────────────
const MOCK_PRODUCTOS: Producto[] = [
  { id: 1, nombre: 'Coca Cola 2L', precio: 3.50, stock: 120, categoria: 'Bebidas', created_at: '2026-05-01T00:00:00' },
  { id: 2, nombre: 'Agua 500ml', precio: 1.20, stock: 8, categoria: 'Bebidas', created_at: '2026-05-01T00:00:00' },
  { id: 3, nombre: 'Sprite 1.5L', precio: 3.00, stock: 45, categoria: 'Bebidas', created_at: '2026-05-02T00:00:00' },
  { id: 4, nombre: 'Pan Integral', precio: 2.75, stock: 0, categoria: 'Panadería', created_at: '2026-05-03T00:00:00' },
  { id: 5, nombre: 'Aceite de Oliva Extra Virgen 750ml', precio: 8.90, stock: 30, categoria: 'Despensa', created_at: '2026-05-03T00:00:00' },
  { id: 6, nombre: 'Arroz 1kg', precio: 1.80, stock: 5, categoria: 'Despensa', created_at: '2026-05-04T00:00:00' },
  { id: 7, nombre: 'Leche Entera Deslactosada Sin Lactosa 1L', precio: 2.50, stock: 15, categoria: 'Lácteos', created_at: '2026-05-05T00:00:00' },
];

function stockBadge(stock: number) {
  if (stock === 0) return { label: 'Sin stock', cls: 'bg-red-100 text-red-600 border-red-200' };
  if (stock <= 10) return { label: 'Stock bajo', cls: 'bg-amber-100 text-amber-700 border-amber-200' };
  return { label: 'En stock', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
}

export function Inventory() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [useMock, setUseMock] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await inventarioApi.list();
      if (res.success && Array.isArray(res.data)) {
        setProducts(res.data);
        setUseMock(false);
      } else {
        throw new Error(res.message);
      }
    } catch (err: any) {
      setProducts(MOCK_PRODUCTOS);
      setUseMock(true);
      setError(`Demo: ${err?.message ?? 'backend no disponible'}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = products.filter(p =>
    p.nombre.toLowerCase().includes(search.toLowerCase()) ||
    (p.categoria ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const lowStockCount = products.filter(p => p.stock <= 10).length;

  return (
    <div className="flex flex-col h-full bg-slate-50 relative">
      {/* Header */}
      <header className="px-4 sm:px-6 pt-8 pb-4 bg-white border-b border-slate-200">
        <button onClick={() => navigate('/')} className="mb-3 flex items-center gap-1.5 text-slate-400 hover:text-slate-600 transition-colors text-sm">
          <ArrowLeft size={16} /> Inicio
        </button>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <Package size={20} className="text-blue-600" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Inventario</h1>
              <p className="text-xs text-slate-500">
                {loading ? 'Cargando...' : `${filtered.length} producto${filtered.length !== 1 ? 's' : ''}`}
                {useMock && <span className="ml-1 text-amber-500">(demo)</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!loading && lowStockCount > 0 && (
              <div className="flex items-center gap-1 bg-amber-50 border border-amber-200 text-amber-700 text-xs px-2.5 py-1 rounded-full">
                <AlertTriangle size={11} />{lowStockCount} bajo
              </div>
            )}
            <button onClick={load} disabled={loading} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors disabled:opacity-40">
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="mt-4 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar producto o categoría..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-slate-100 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-400 transition-all"
          />
        </div>

        {error && (
          <div className="mt-2 flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
            <AlertCircle size={12} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </header>

      {/* Tabla - Versión responsiva */}
      <div className="flex-1 overflow-y-auto">
        {/* Header - hidden en móvil, visible en desktop */}
        <div className="hidden sm:grid sm:grid-cols-[1fr_100px_110px] px-4 sm:px-6 py-3 bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider sticky top-0 z-10">
          <span>Producto</span>
          <span className="text-center">Stock</span>
          <span className="text-right">Precio</span>
        </div>

        {/* Lista de productos */}
        <div className="divide-y divide-slate-100">
          {loading ? (
            [...Array(5)].map((_, i) => (
              <div key={i} className="px-4 sm:px-6 py-4 animate-pulse">
                <div className="flex justify-between items-start gap-4">
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-40 bg-slate-200 rounded" />
                    <div className="h-3 w-20 bg-slate-100 rounded" />
                  </div>
                  <div className="text-right">
                    <div className="h-4 w-16 bg-slate-200 rounded mb-2" />
                    <div className="h-6 w-14 bg-slate-200 rounded-full" />
                  </div>
                </div>
              </div>
            ))
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Package size={40} className="mb-3 opacity-30" />
              <p className="text-sm">No se encontraron productos</p>
            </div>
          ) : (
            filtered.map(p => {
              const badge = stockBadge(p.stock);
              return (
                <div key={p.id} className="px-4 sm:px-6 py-4 bg-white hover:bg-blue-50/30 transition-colors">
                  {/* Vista móvil (stack) */}
                  <div className="sm:hidden">
                    <div className="flex justify-between items-start gap-3">
                      <div className="flex-1">
                        <p className="font-semibold text-slate-800 text-sm break-words">
                          {p.nombre}
                        </p>
                        {p.categoria && (
                          <p className="text-xs text-slate-400 mt-1">
                            {p.categoria}
                          </p>
                        )}
                        {p.descripcion && (
                          <p className="text-xs text-slate-300 mt-1 break-words">
                            {p.descripcion}
                          </p>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono font-bold text-blue-600 text-sm">
                          ${p.precio.toFixed(2)}
                        </p>
                        <div className="flex flex-col items-end gap-1 mt-2">
                          <span className="font-mono font-bold text-slate-700 text-base">
                            {p.stock}
                          </span>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Vista desktop (tabla) */}
                  <div className="hidden sm:grid sm:grid-cols-[1fr_100px_110px] sm:items-center sm:gap-4">
                    <div>
                      <p className="font-semibold text-slate-800 text-sm break-words">
                        {p.nombre}
                      </p>
                      {p.categoria && (
                        <p className="text-xs text-slate-400 mt-0.5">
                          {p.categoria}
                        </p>
                      )}
                      {p.descripcion && (
                        <p className="text-xs text-slate-300 mt-0.5 break-words">
                          {p.descripcion}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <span className="font-mono font-bold text-slate-700 text-base">
                        {p.stock}
                      </span>
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-right font-mono font-bold text-blue-600 text-base whitespace-nowrap">
                      ${p.precio.toFixed(2)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* FAB → AI */}
      <button
        onClick={() => navigate('/ai')}
        title="Asistente IA"
        className="fixed bottom-24 right-5 w-14 h-14 bg-gradient-to-br from-blue-500 to-cyan-500 text-white rounded-full shadow-xl flex items-center justify-center hover:scale-110 active:scale-95 transition-transform z-50"
      >
        <Brain size={22} />
      </button>
    </div>
  );
}