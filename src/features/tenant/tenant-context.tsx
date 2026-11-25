import { createContext, useContext } from 'react';
import type { TenantStorefrontData, TenantTheme } from '@/types/domain';

export const DEFAULT_STOREFRONT_THEME: TenantTheme = {
  bg: '#121212',
  surface: '#1C1C1C',
  surfaceElevated: '#242424',
  primary: '#E52535',
  primaryHover: '#C81E2D',
  text: '#FFFFFF',
  cream: '#F5EFE6',
  textMuted: '#A3A3A3',
  border: '#2C2C2C',
};

export interface TenantContextValue {
  slug: string;
  theme: TenantTheme;
  storefront: TenantStorefrontData | null;
}

export const TenantContext = createContext<TenantContextValue>({
  slug: 'campos-pizza',
  theme: DEFAULT_STOREFRONT_THEME,
  storefront: null,
});

export function useTenantContext(): TenantContextValue {
  return useContext(TenantContext);
}
