import { useState } from 'react';
import { Outlet, useParams } from 'react-router-dom';
import { TenantThemeProvider } from '@/features/tenant/TenantThemeProvider';
import { useTenantStorefront } from '@/features/tenant/useTenantStorefront';
import { StorefrontHeader } from '@/features/storefront/components/StorefrontHeader';
import { StorefrontFooter } from '@/features/storefront/components/StorefrontFooter';
import { MobileCartBar } from '@/features/storefront/components/MobileCartBar';
import { CartDrawer } from '@/features/storefront/components/CartDrawer';
import { TenantNotFoundState } from '@/features/storefront/components/TenantNotFoundState';

export function StorefrontShell() {
  const { slug = 'campos-pizza' } = useParams<{ slug: string }>();
  const { data: storefront, isLoading } = useTenantStorefront(slug);
  const [isCartOpen, setIsCartOpen] = useState(false);

  return (
    <TenantThemeProvider
      slug={slug}
      theme={storefront?.tenant.theme}
      storefront={storefront ?? null}
    >
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-[var(--tenant-primary)] focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Pular para o conteúdo principal
      </a>

      {storefront ? (
        <StorefrontHeader
          storefront={storefront}
          onOpenCart={() => setIsCartOpen(true)}
        />
      ) : null}

      <main
        id="conteudo-principal"
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6"
      >
        {isLoading ? (
          <div className="space-y-4 py-8">
            <div className="h-48 animate-pulse rounded-lg bg-[var(--tenant-surface)]" />
            <div className="h-12 animate-pulse rounded-lg bg-[var(--tenant-surface)]" />
          </div>
        ) : storefront ? (
          <Outlet />
        ) : (
          <TenantNotFoundState slug={slug} />
        )}
      </main>

      {storefront ? (
        <>
          <StorefrontFooter storefront={storefront} />
          <MobileCartBar tenantSlug={storefront.tenant.slug} />
          <CartDrawer
            isOpen={isCartOpen}
            tenantSlug={storefront.tenant.slug}
            onClose={() => setIsCartOpen(false)}
          />
        </>
      ) : null}
    </TenantThemeProvider>
  );
}
