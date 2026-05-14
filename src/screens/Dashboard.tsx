import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Users, Package, TrendingUp, DollarSign, Plus, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const data = [
  { name: 'Lun', ventas: 4000 },
  { name: 'Mar', ventas: 3000 },
  { name: 'Mie', ventas: 2000 },
  { name: 'Jue', ventas: 2780 },
  { name: 'Vie', ventas: 1890 },
  { name: 'Sab', ventas: 2390 },
  { name: 'Dom', ventas: 3490 },
];

export function Dashboard() {
  const navigate = useNavigate();

  const stats = [
    { label: 'Ingresos', value: '$12,450', icon: DollarSign, color: 'bg-emerald-500', trend: '+12.5%' },
    { label: 'Productos', value: '450', icon: Package, color: 'bg-blue-500', trend: '+3.2%' },
    { label: 'Clientes', value: '1,280', icon: Users, color: 'bg-violet-500', trend: '+5.4%' },
  ];

  return (
    <div className="flex flex-col h-full bg-slate-50">
      {/* Header */}
      <header className="px-6 pt-8 pb-4">
        <h1 className="text-2xl font-bold text-slate-900">Dashboard ERP</h1>
        <p className="text-sm text-slate-500">Bienvenido de nuevo, Administrador</p>
      </header>

      <div className="flex-1 overflow-y-auto px-6 space-y-6 pb-6">
        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-4">
          {stats.map((stat) => (
            <div key={stat.label} className="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-3">
              <div className={`${stat.color} w-10 h-10 rounded-xl flex items-center justify-center text-white`}>
                <stat.icon size={20} />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-widest">{stat.label}</h3>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold text-slate-800">{stat.value}</span>
                  <span className="text-[10px] text-emerald-500 font-bold">{stat.trend}</span>
                </div>
              </div>
            </div>
          ))}
          <div 
             onClick={() => navigate('/ai')}
             className="p-4 bg-blue-600 border border-blue-700 rounded-2xl shadow-sm flex flex-col justify-between text-white cursor-pointer hover:bg-blue-700 transition-all"
          >
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <Plus size={20} />
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-widest opacity-80">Nueva Acción</h3>
              <span className="text-sm font-bold">Usar IA</span>
            </div>
          </div>
        </div>

        {/* Chart Section */}
        <div className="p-6 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-bold text-slate-800 flex items-center gap-2">
              <TrendingUp size={18} className="text-blue-500" />
              Ventas Semanales
            </h2>
          </div>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="ventas" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-4">
          <button onClick={() => navigate('/sales')} className="p-4 bg-slate-900 text-white rounded-2xl flex flex-col items-center gap-2 font-medium">
            <DollarSign size={20} />
            Nueva Venta
          </button>
          <button onClick={() => navigate('/purchases')} className="p-4 bg-white border border-slate-200 text-slate-800 rounded-2xl flex flex-col items-center gap-2 font-medium">
            <ShoppingCart size={20} />
            Nueva Compra
          </button>
        </div>
      </div>
    </div>
  );
}
