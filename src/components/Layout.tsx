import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Package, ShoppingBag, ShoppingCart } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion } from 'motion/react';

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: 'Inicio',     path: '/' },
  { icon: Users,           label: 'Clientes',   path: '/customers' },
  { icon: Package,         label: 'Inventario', path: '/inventory' },
  { icon: ShoppingBag,     label: 'Compras',    path: '/purchases' },
  { icon: ShoppingCart,    label: 'Ventas',     path: '/sales' },
];

export function Layout() {
  const navigate  = useNavigate();
  const location  = useLocation();

  return (
    <div className="flex flex-col h-screen max-w-md mx-auto bg-white shadow-2xl overflow-hidden">
      {/* ── Main content — pb-20 deja espacio al navbar fijo ── */}
      <main className="flex-1 overflow-y-auto pb-20">
        <Outlet />
      </main>

      {/* ── Bottom Navigation Bar (fixed) ── */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white/95 backdrop-blur-sm border-t border-slate-200 px-2 py-2 flex justify-around items-center z-50 safe-area-bottom">
        {NAV_ITEMS.map(({ icon: Icon, label, path }) => {
          const isActive = path === '/'
            ? location.pathname === '/'
            : location.pathname.startsWith(path);

          return (
            <button
              key={path}
              id={`nav-${label.toLowerCase()}`}
              onClick={() => navigate(path)}
              className={cn(
                'relative flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all min-w-[56px]',
                isActive
                  ? 'text-indigo-600'
                  : 'text-slate-400 hover:text-slate-600 hover:bg-slate-50'
              )}
            >
              {/* Active pill indicator */}
              {isActive && (
                <motion.div
                  layoutId="activeTab"
                  className="absolute inset-0 bg-indigo-50 rounded-xl"
                  transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
                />
              )}
              <Icon
                size={22}
                strokeWidth={isActive ? 2.5 : 1.8}
                className="relative z-10"
              />
              <span className="relative z-10 text-[10px] font-semibold tracking-wide leading-none">
                {label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
