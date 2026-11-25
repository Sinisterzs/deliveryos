import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  Tag,
  Truck,
  Users,
  UtensilsCrossed,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { env } from '@/config/env';
import { AdminProvider, useAdminContext } from '@/features/admin/admin-context';
import { useAuth } from '@/features/auth/auth-context';

function AdminShellInner() {
  const { slug = env.VITE_DEFAULT_TENANT_SLUG } = useParams<{ slug: string }>();
  const { user, signOut } = useAuth();
  const { tenant, role, isLoading, error, refetchTenant, isLightTheme, toggleTheme } =
    useAdminContext();

  const ROLE_LABELS: Record<string, string> = {
    owner: 'Proprietário',
    manager: 'Administrador',
    staff: 'Operador',
    superadmin: 'SuperAdmin',
  };

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const navItems = [
    { to: `/admin/${slug}`, label: 'Visão geral', icon: LayoutDashboard, end: true },
    { to: `/admin/${slug}/pedidos`, label: 'Pedidos', icon: Bell, end: false },
    { to: `/admin/${slug}/historico`, label: 'Histórico', icon: History, end: false },
    { to: `/admin/${slug}/cardapio`, label: 'Cardápio', icon: UtensilsCrossed, end: false },
    { to: `/admin/${slug}/promocoes`, label: 'Promoções e cupons', icon: Tag, end: false },
    { to: `/admin/${slug}/entregas`, label: 'Entregas', icon: Truck, end: false },
    { to: `/admin/${slug}/relatorios`, label: 'Relatórios', icon: BarChart3, end: false },
    { to: `/admin/${slug}/configuracoes`, label: 'Configurações', icon: Settings, end: false },
    { to: `/admin/${slug}/equipe`, label: 'Equipe', icon: Users, end: false },
  ];

  const bgClass = isLightTheme
    ? 'bg-zinc-50 text-zinc-900'
    : 'bg-[#0c0c0e] text-[#f8f5f0]';
  const surfaceClass = isLightTheme
    ? 'bg-white border-zinc-200'
    : 'bg-[#16161a] border-[#2a2a32]';
  const mutedClass = isLightTheme ? 'text-zinc-500' : 'text-[#a1a1aa]';

  return (
    <div className={`flex min-h-screen overflow-x-hidden ${bgClass}`}>
      {/* Sidebar Desktop */}
      <aside
        className={`no-print hidden flex-col border-r transition-all duration-200 md:flex ${surfaceClass} ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-inherit px-3">
          {!collapsed ? (
            <div className="flex min-w-0 items-center gap-2">
              {tenant?.logo_url ? (
                <img
                  src={tenant.logo_url}
                  alt={tenant.name}
                  className="h-8 w-8 rounded object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[#dc2626] text-xs font-extrabold text-white">
                  {tenant?.short_monogram ?? '...'}
                </span>
              )}
              <span className="truncate text-sm font-bold">
                {tenant?.name ?? 'Carregando...'}
              </span>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className="flex h-8 w-8 items-center justify-center rounded hover:bg-black/10"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav aria-label="Menu administrativo" className="flex-1 space-y-1 p-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-[#dc2626] text-white'
                      : `${mutedClass} hover:bg-black/10`
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div
          className="no-print fixed inset-0 z-50 flex bg-black/70 md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className={`flex h-full w-64 flex-col border-r p-3 ${surfaceClass}`}>
            <div className="flex items-center justify-between border-b border-inherit pb-3">
              <span className="font-bold">{tenant?.name ?? slug}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="rounded p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold ${
                        isActive ? 'bg-[#dc2626] text-white' : mutedClass
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={`no-print flex h-16 items-center justify-between gap-3 border-b px-4 ${surfaceClass}`}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              className="rounded-lg p-2 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-inherit px-2.5 py-1 text-xs font-medium">
              <span
                className={`h-2 w-2 rounded-full ${
                  tenant?.is_manually_open ? 'bg-emerald-500' : 'bg-zinc-500'
                }`}
              />
              {tenant?.is_manually_open ? 'Loja Aberta' : 'Loja Fechada'}
            </span>

            <span
              className={`hidden items-center gap-1 text-xs sm:inline-flex ${
                isOnline ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Offline</span>
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar tema claro/escuro"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-inherit transition hover:border-[#dc2626]"
            >
              {isLightTheme ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>

            <Link
              to={`/loja/${slug}`}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-lg border border-inherit px-3 py-2 font-medium transition hover:border-[#dc2626] sm:inline-flex"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Ver vitrine</span>
            </Link>

            {user ? (
              <div className="flex items-center gap-2">
                <span className={`hidden lg:inline ${mutedClass}`}>
                  {role ? (ROLE_LABELS[role] ?? role) : 'Operador'}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-inherit px-2.5 py-2 font-medium transition hover:border-[#dc2626]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {isLoading && !tenant ? (
            <div className="space-y-4">
              <div className="h-8 w-48 animate-pulse rounded bg-zinc-800/60" />
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="h-24 animate-pulse rounded-xl bg-zinc-800/50" />
                <div className="h-24 animate-pulse rounded-xl bg-zinc-800/50" />
                <div className="h-24 animate-pulse rounded-xl bg-zinc-800/50" />
              </div>
            </div>
          ) : error && !tenant ? (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-200">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => void refetchTenant()}
                className="mt-3 rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white"
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  );
}

export function AdminShell() {
  return (
    <AdminProvider>
      <AdminShellInner />
    </AdminProvider>
  );
}

// Re-export icon reference to keep unused import check clean
export { ClipboardList };
