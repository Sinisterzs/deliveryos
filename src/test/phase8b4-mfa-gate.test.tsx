import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminProvider, useAdminContext } from '@/features/admin/admin-context';
import { AuthProvider } from '@/features/auth/auth-context';
import { RequireSuperAdmin } from '@/features/auth/components/RequireSuperAdmin';
import { RequireTenantRole } from '@/features/auth/components/RequireTenantRole';

const fake = vi.hoisted(() => ({
  aal: 'aal1',
  factors: [] as Array<{ id: string; status: string }>,
  isSuperadmin: true,
  memberships: [] as unknown[],
  verify: vi.fn(() => Promise.resolve({ error: null })),
}));

vi.mock('@/lib/supabase', () => {
  const table = (name: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: () =>
        Promise.resolve({
          data:
            name === 'profiles'
              ? { id: 'u-1', full_name: 'SA', is_superadmin: fake.isSuperadmin }
              : null,
          error: null,
        }),
      then: (resolve: (value: unknown) => unknown) =>
        resolve({ data: fake.memberships, error: null }),
    };
    return query;
  };
  const client = {
    from: table,
    auth: {
      getSession: () =>
        Promise.resolve({ data: { session: { user: { id: 'u-1' } } } }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
      mfa: {
        getAuthenticatorAssuranceLevel: () =>
          Promise.resolve({ data: { currentLevel: fake.aal } }),
        listFactors: () => Promise.resolve({ data: { totp: fake.factors } }),
        challengeAndVerify: fake.verify,
      },
    },
  };
  return { getSupabaseClient: () => client };
});

function Role() {
  const { role } = useAdminContext();
  return <p>papel: {role ?? 'nenhum'}</p>;
}

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/admin/:slug"
            element={
              <RequireTenantRole>
                <AdminProvider>
                  <Role />
                </AdminProvider>
              </RequireTenantRole>
            }
          />
          <Route
            path="/superadmin"
            element={
              <RequireSuperAdmin>
                <p>visão geral</p>
              </RequireSuperAdmin>
            }
          />
          <Route
            path="/superadmin/configuracoes"
            element={
              <RequireSuperAdmin>
                <p>configurar MFA</p>
              </RequireSuperAdmin>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

const ownerOf = (slug: string) => [
  { tenant_id: 't-1', role: 'owner', tenants: { slug } },
];

beforeEach(() => {
  fake.aal = 'aal1';
  fake.factors = [];
  fake.isSuperadmin = true;
  fake.memberships = [];
});

describe('SuperAdmin sem MFA no painel', () => {
  it('sem fator cadastrado, é levado à tela que ativa o MFA', async () => {
    open('/superadmin');
    expect(await screen.findByText('configurar MFA')).toBeTruthy();
    expect(screen.queryByText('visão geral')).toBeNull();
  });

  it('com fator cadastrado, precisa informar o código', async () => {
    fake.factors = [{ id: 'f-1', status: 'verified' }];
    open('/superadmin');
    expect(await screen.findByLabelText('Código TOTP')).toBeTruthy();
    expect(screen.queryByText('visão geral')).toBeNull();
  });

  it('com dois fatores, verifica pelo autenticador escolhido', async () => {
    fake.factors = [
      { id: 'f-1', status: 'verified' },
      { id: 'f-2', status: 'verified' },
    ];
    open('/superadmin');
    fireEvent.change(await screen.findByLabelText('Autenticador'), {
      target: { value: 'f-2' },
    });
    fireEvent.change(screen.getByLabelText('Código TOTP'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar acesso' }));
    await waitFor(() =>
      expect(fake.verify).toHaveBeenCalledWith({
        factorId: 'f-2',
        code: '123456',
      }),
    );
  });

  it('com um único fator, não pede para escolher', async () => {
    fake.factors = [{ id: 'f-1', status: 'verified' }];
    open('/superadmin');
    await screen.findByLabelText('Código TOTP');
    expect(screen.queryByLabelText('Autenticador')).toBeNull();
  });

  it('não abre estabelecimento alheio antes do código', async () => {
    fake.factors = [{ id: 'f-1', status: 'verified' }];
    open('/admin/forno');
    expect(await screen.findByLabelText('Código TOTP')).toBeTruthy();
    expect(screen.queryByText(/papel:/)).toBeNull();
  });

  it('na própria loja age somente com o papel de lojista', async () => {
    fake.memberships = ownerOf('forno');
    open('/admin/forno');
    expect(await screen.findByText('papel: owner')).toBeTruthy();
  });

  it('com MFA, abre qualquer estabelecimento como SuperAdmin', async () => {
    fake.aal = 'aal2';
    open('/admin/forno');
    expect(await screen.findByText('papel: superadmin')).toBeTruthy();
  });

  it('usuário comum sem vínculo continua com acesso negado', async () => {
    fake.isSuperadmin = false;
    open('/admin/forno');
    expect(await screen.findByText('Acesso negado')).toBeTruthy();
  });
});
