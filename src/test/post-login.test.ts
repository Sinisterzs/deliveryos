import { describe, expect, it } from 'vitest';
import { resolvePostLoginPath } from '@/features/auth/post-login';

describe('resolvePostLoginPath', () => {
  it('usa redirectParam seguro quando diferente de / e /login', () => {
    expect(
      resolvePostLoginPath({
        redirectParam: '/admin/forno-sul-demo/pedidos',
        profile: null,
        memberships: [],
      }),
    ).toBe('/admin/forno-sul-demo/pedidos');
  });

  it('ignora redirectParam vazio, / ou //externo e resolve pelo vínculo', () => {
    expect(
      resolvePostLoginPath({
        redirectParam: '/',
        profile: { id: 'u1', fullName: 'Owner', isSuperadmin: false },
        memberships: [
          {
            tenantId: 't1',
            tenantSlug: 'forno-sul-demo',
            role: 'owner',
          },
        ],
      }),
    ).toBe('/admin/forno-sul-demo');

    expect(
      resolvePostLoginPath({
        redirectParam: '//evil.com',
        profile: { id: 'u1', fullName: 'SA', isSuperadmin: true },
        memberships: [],
      }),
    ).toBe('/superadmin');
  });

  it('redireciona usuário com múltiplos estabelecimentos ou nenhum para /admin', () => {
    expect(
      resolvePostLoginPath({
        redirectParam: null,
        profile: { id: 'u1', fullName: 'Multi', isSuperadmin: false },
        memberships: [
          { tenantId: 't1', tenantSlug: 'forno-sul-demo', role: 'owner' },
          { tenantId: 't2', tenantSlug: 'bela-massa-demo', role: 'manager' },
        ],
      }),
    ).toBe('/admin');

    expect(
      resolvePostLoginPath({
        redirectParam: null,
        profile: { id: 'u2', fullName: 'Sem Loja', isSuperadmin: false },
        memberships: [],
      }),
    ).toBe('/admin');
  });
});
