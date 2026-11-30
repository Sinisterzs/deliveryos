import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { StorefrontShell } from '@/components/layout/StorefrontShell';
import { LandingPage } from '@/features/landing/pages/LandingPage';
import { NotFoundPage } from '@/components/feedback/NotFoundPage';
import { StoreHomePage } from '@/features/storefront/pages/StoreHomePage';
import { StoreMenuPage } from '@/features/storefront/pages/StoreMenuPage';
import { StoreCartPage } from '@/features/storefront/pages/StoreCartPage';
import { StoreCheckoutPage } from '@/features/storefront/pages/StoreCheckoutPage';
import { OrderTrackingPage } from '@/features/storefront/pages/OrderTrackingPage';
import { RequireTenantRole } from '@/features/auth/components/RequireTenantRole';
import { RequireSuperAdmin } from '@/features/auth/components/RequireSuperAdmin';

const AdminEntryPage = lazy(() =>
  import('@/features/admin/pages/AdminEntryPage').then((m) => ({
    default: m.AdminEntryPage,
  })),
);
const AdminShell = lazy(() =>
  import('@/components/layout/AdminShell').then((m) => ({
    default: m.AdminShell,
  })),
);
const AdminOverviewPage = lazy(() =>
  import('@/features/admin/pages/AdminOverviewPage').then((m) => ({
    default: m.AdminOverviewPage,
  })),
);
const AdminOrdersPage = lazy(() =>
  import('@/features/admin/pages/AdminOrdersPage').then((m) => ({
    default: m.AdminOrdersPage,
  })),
);
const AdminHistoryPage = lazy(() =>
  import('@/features/admin/pages/AdminHistoryPage').then((m) => ({
    default: m.AdminHistoryPage,
  })),
);
const AdminMenuPage = lazy(() =>
  import('@/features/admin/pages/AdminMenuPage').then((m) => ({
    default: m.AdminMenuPage,
  })),
);
const AdminPromotionsPage = lazy(() =>
  import('@/features/admin/pages/AdminPromotionsPage').then((m) => ({
    default: m.AdminPromotionsPage,
  })),
);
const AdminDeliveryPage = lazy(() =>
  import('@/features/admin/pages/AdminDeliveryPage').then((m) => ({
    default: m.AdminDeliveryPage,
  })),
);
const AdminReportsPage = lazy(() =>
  import('@/features/admin/pages/AdminReportsPage').then((m) => ({
    default: m.AdminReportsPage,
  })),
);
const AdminSettingsPage = lazy(() =>
  import('@/features/admin/pages/AdminSettingsPage').then((m) => ({
    default: m.AdminSettingsPage,
  })),
);
const AdminTeamPage = lazy(() =>
  import('@/features/admin/pages/AdminTeamPage').then((m) => ({
    default: m.AdminTeamPage,
  })),
);

const SuperAdminShell = lazy(() =>
  import('@/components/layout/SuperAdminShell').then((m) => ({
    default: m.SuperAdminShell,
  })),
);
const SuperAdminOverviewPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminOverviewPage').then((m) => ({
    default: m.SuperAdminOverviewPage,
  })),
);
const SuperAdminTenantsPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminTenantsPage').then((m) => ({
    default: m.SuperAdminTenantsPage,
  })),
);
const SuperAdminOnboardingPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminOnboardingPage').then((m) => ({
    default: m.SuperAdminOnboardingPage,
  })),
);
const SuperAdminSubscriptionsPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminSubscriptionsPage').then(
    (m) => ({ default: m.SuperAdminSubscriptionsPage }),
  ),
);
const SuperAdminPlansPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminPlansPage').then((m) => ({
    default: m.SuperAdminPlansPage,
  })),
);
const SuperAdminFinancePage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminFinancePage').then((m) => ({
    default: m.SuperAdminFinancePage,
  })),
);
const SuperAdminUsersPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminUsersPage').then((m) => ({
    default: m.SuperAdminUsersPage,
  })),
);
const SuperAdminAuditPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminAuditPage').then((m) => ({
    default: m.SuperAdminAuditPage,
  })),
);
const SuperAdminSettingsPage = lazy(() =>
  import('@/features/superadmin/pages/SuperAdminSettingsPage').then((m) => ({
    default: m.SuperAdminSettingsPage,
  })),
);

const LoginPage = lazy(() =>
  import('@/features/auth/pages/LoginPage').then((m) => ({
    default: m.LoginPage,
  })),
);
const AcceptInvitePage = lazy(() =>
  import('@/features/auth/pages/AcceptInvitePage').then((m) => ({
    default: m.AcceptInvitePage,
  })),
);
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/pages/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import('@/features/auth/pages/ResetPasswordPage').then((m) => ({
    default: m.ResetPasswordPage,
  })),
);
const LegalDocumentPage = lazy(() =>
  import('@/features/legal/pages/LegalDocumentPage').then((m) => ({
    default: m.LegalDocumentPage,
  })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-xs text-[#a1a1aa]">
      Carregando módulo...
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/convite/:token" element={<AcceptInvitePage />} />
        <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
        <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
        <Route path="/privacidade" element={<LegalDocumentPage kind="privacy" />} />
        <Route path="/termos" element={<LegalDocumentPage kind="terms" />} />

        <Route path="/loja/:slug" element={<StorefrontShell />}>
          <Route index element={<StoreHomePage />} />
          <Route path="cardapio" element={<StoreMenuPage />} />
          <Route path="carrinho" element={<StoreCartPage />} />
          <Route path="checkout" element={<StoreCheckoutPage />} />
          <Route path="pedido/:token" element={<OrderTrackingPage />} />
        </Route>

        <Route path="/admin" element={<AdminEntryPage />} />

        <Route
          path="/admin/:slug"
          element={
            <RequireTenantRole>
              <AdminShell />
            </RequireTenantRole>
          }
        >
          <Route index element={<AdminOverviewPage />} />
          <Route path="pedidos" element={<AdminOrdersPage />} />
          <Route path="historico" element={<AdminHistoryPage />} />
          <Route path="cardapio" element={<AdminMenuPage />} />
          <Route path="promocoes" element={<AdminPromotionsPage />} />
          <Route path="entregas" element={<AdminDeliveryPage />} />
          <Route path="relatorios" element={<AdminReportsPage />} />
          <Route path="configuracoes" element={<AdminSettingsPage />} />
          <Route path="equipe" element={<AdminTeamPage />} />
        </Route>

        <Route
          path="/superadmin"
          element={
            <RequireSuperAdmin>
              <SuperAdminShell />
            </RequireSuperAdmin>
          }
        >
          <Route index element={<SuperAdminOverviewPage />} />
          <Route path="estabelecimentos" element={<SuperAdminTenantsPage />} />
          <Route
            path="estabelecimentos/novo"
            element={<SuperAdminOnboardingPage />}
          />
          <Route path="assinaturas" element={<SuperAdminSubscriptionsPage />} />
          <Route path="planos" element={<SuperAdminPlansPage />} />
          <Route path="financeiro" element={<SuperAdminFinancePage />} />
          <Route path="usuarios" element={<SuperAdminUsersPage />} />
          <Route path="auditoria" element={<SuperAdminAuditPage />} />
          <Route path="configuracoes" element={<SuperAdminSettingsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
