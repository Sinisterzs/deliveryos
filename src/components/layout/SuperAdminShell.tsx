import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  DollarSign,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { APP_NAME } from '@/config/constants';
import { useAuth } from '@/features/auth/auth-context';
import {
  SuperAdminProvider,
  useSuperAdminContext,
} from '@/features/superadmin/superadmin-context';

function SuperAdminShellInner() {
  const { user, profile, aal, signOut } = useAuth();
  const { isLightTheme, toggleTheme, surfaceClass, mutedClass } =
    useSuperAdminContext();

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
    { to: '/superadmin', label: 'Visão geral', icon: LayoutDashboard, end: true },
    { to: '/superadmin/estabelecimentos', label: 'Estabelecimentos', icon: Building2, end: false },
    { to: '/superadmin/assinaturas', label: 'Assinaturas', icon: CreditCard, end: false },
    { to: '/superadmin/planos', label: 'Planos', icon: Layers, end: false },
    { to: '/superadmin/financeiro', label: 'Financeiro', icon: DollarSign, end: false },
    { to: '/superadmin/usuarios', label: 'Usuários', icon: Users, end: false },
    { to: '/superadmin/auditoria', label: 'Auditoria', icon: FileText, end: false },
    { to: '/superadmin/configuracoes', label: 'Configurações', icon: Settings, end: false },
  ];

  const bgClass = isLightTheme
    ? 'bg-slate-50 text-slate-900'
    : 'bg-[#0B1120] text-slate-100';

  return (
    <div className={`flex min-h-screen ${bgClass}`}>
      {/* Sidebar Desktop */}
      <aside
        className={`hidden flex-col border-r transition-all duration-200 md:flex ${surfaceClass} ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-inherit px-3">
          {!collapsed ? (
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-extrabold text-white">
                DO
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold tracking-tight">
                  {APP_NAME}
                </p>
                <p className={`truncate text-[10px] font-medium uppercase ${mutedClass}`}>
                  Platform Control
                </p>
              </div>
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

        <nav aria-label="Menu SuperAdmin" className="flex-1 space-y-1 p-2">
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
                      ? 'bg-indigo-600 text-white'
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
          className="fixed inset-0 z-50 flex bg-black/70 md:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className={`flex h-full w-64 flex-col border-r p-3 ${surfaceClass}`}>
            <div className="flex items-center justify-between border-b border-inherit pb-3">
              <span className="font-bold">{APP_NAME} SuperAdmin</span>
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
                        isActive ? 'bg-indigo-600 text-white' : mutedClass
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
          className={`flex h-16 items-center justify-between gap-3 border-b px-4 ${surfaceClass}`}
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

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border border-inherit px-2.5 py-1 text-xs font-medium ${
                aal === 'aal2' ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {aal === 'aal2' ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>MFA AAL2 Ativo</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>MFA Pendente</span>
                </>
              )}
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
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-inherit transition hover:border-indigo-500"
            >
              {isLightTheme ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span className={`hidden lg:inline ${mutedClass}`}>
                  {profile?.fullName || user.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="inline-flex items-center gap-1 rounded-lg border border-inherit px-2.5 py-2 font-medium transition hover:border-indigo-500"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            ) : null}
          </div>
        </header>

        {aal !== 'aal2' ? (
          <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
            Operações privilegiadas (cadastro de estabelecimentos, assinaturas e
            financeiro) exigem MFA AAL2 ativo.{' '}
            <Link
              to="/superadmin/configuracoes"
              className="font-semibold underline"
            >
              Ativar MFA agora
            </Link>
            .
          </div>
        ) : null}

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function SuperAdminShell() {
  return (
    <SuperAdminProvider>
      <SuperAdminShellInner />
    </SuperAdminProvider>
  );
}
