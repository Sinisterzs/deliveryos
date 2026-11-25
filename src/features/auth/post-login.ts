import type { TenantMembership, UserProfile } from '@/features/auth/auth-context';

interface ResolvePostLoginParams {
  redirectParam: string | null;
  profile: UserProfile | null;
  memberships: TenantMembership[];
}

function isSafeCustomRedirect(raw: string | null): raw is string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) {
    return false;
  }
  return raw !== '/' && raw !== '/login';
}

export function resolvePostLoginPath({
  redirectParam,
  profile,
  memberships,
}: ResolvePostLoginParams): string {
  if (isSafeCustomRedirect(redirectParam)) {
    return redirectParam;
  }
  if (memberships.length === 1 && memberships[0]) {
    return `/admin/${memberships[0].tenantSlug}`;
  }
  if (memberships.length > 1) {
    return '/admin';
  }
  if (profile?.isSuperadmin) {
    return '/superadmin';
  }
  return '/admin';
}
