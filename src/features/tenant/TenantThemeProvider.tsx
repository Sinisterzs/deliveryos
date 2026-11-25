import type { CSSProperties, ReactNode } from 'react';
import {
  DEFAULT_STOREFRONT_THEME,
  TenantContext,
} from '@/features/tenant/tenant-context';
import type { TenantStorefrontData, TenantTheme } from '@/types/domain';

interface TenantThemeProviderProps {
  slug: string;
  theme?: TenantTheme;
  storefront?: TenantStorefrontData | null;
  children: ReactNode;
}

export function TenantThemeProvider({
  slug,
  theme = DEFAULT_STOREFRONT_THEME,
  storefront = null,
  children,
}: TenantThemeProviderProps) {
  const style = {
    '--tenant-bg': theme.bg,
    '--tenant-surface': theme.surface,
    '--tenant-surface-elevated': theme.surfaceElevated,
    '--tenant-primary': theme.primary,
    '--tenant-primary-hover': theme.primaryHover,
    '--tenant-text': theme.text,
    '--tenant-cream': theme.cream,
    '--tenant-text-muted': theme.textMuted,
    '--tenant-border': theme.border,
  } as CSSProperties;

  return (
    <TenantContext.Provider value={{ slug, theme, storefront }}>
      <div
        style={style}
        className="flex min-h-screen flex-col bg-[var(--tenant-bg)] text-[var(--tenant-text)]"
      >
        {children}
      </div>
    </TenantContext.Provider>
  );
}
