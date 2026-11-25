import { StorefrontCatalogView } from '@/features/storefront/components/StorefrontCatalogView';
import { useTenantContext } from '@/features/tenant/tenant-context';

export function StoreMenuPage() {
  const { storefront } = useTenantContext();

  if (!storefront) {
    return null;
  }

  return <StorefrontCatalogView storefront={storefront} showHero={false} />;
}
