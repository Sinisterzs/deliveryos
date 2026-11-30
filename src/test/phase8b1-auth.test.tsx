import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/features/auth/auth-context';
import { AcceptInvitePage } from '@/features/auth/pages/AcceptInvitePage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';

type Listener = (event: string, session: unknown) => Promise<void> | void;

const fake = vi.hoisted(() => ({
  session: null as null | {
    user: { id: string; email: string; user_metadata?: Record<string, unknown> };
  },
  factors: [] as Array<{ id: string; status: string; created_at?: string }>,
  listeners: [] as unknown[],
  memberships: [] as unknown[],
  rpc: vi.fn(),
  signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  challengeAndVerify: vi.fn(),
}));

vi.mock('@/lib/supabase', () => {
  const table = (name: string) => {
    const query = {
      select: () => query,
      eq: () => query,
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      then: (resolve: (value: unknown) => unknown) =>
        resolve({ data: name === 'tenant_members' ? fake.memberships : [], error: null }),
    };
    return query;
  };
  const client = {
    rpc: fake.rpc,
    from: table,
    auth: {
      getSession: () => Promise.resolve({ data: { session: fake.session } }),
      onAuthStateChange: (listener: unknown) => {
        fake.listeners.push(listener);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signUp: fake.signUp,
      resetPasswordForEmail: fake.resetPasswordForEmail,
      updateUser: fake.updateUser,
      signOut: fake.signOut,
      mfa: {
        getAuthenticatorAssuranceLevel: () =>
          Promise.resolve({ data: { currentLevel: 'aal1' } }),
        listFactors: () => Promise.resolve({ data: { totp: fake.factors } }),
        challengeAndVerify: fake.challengeAndVerify,
      },
    },
  };
  return { getSupabaseClient: () => client };
});

const emit = async (event: string) => {
  for (const listener of fake.listeners as Listener[]) {
    await listener(event, fake.session);
  }
};

const renderAt = (path: string, element: React.ReactNode, route = path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <Routes>
          <Route path={route} element={element} />
          <Route path="/admin/:slug" element={<MembershipProbe />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );

function MembershipProbe() {
  const { hasTenantAccess } = useAuth();
  return <p>{hasTenantAccess('forno') ? 'painel liberado' : 'sem acesso'}</p>;
}

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  window.sessionStorage.clear();
  fake.session = null;
  fake.listeners = [];
  fake.memberships = [];
  fake.factors = [{ id: 'f-1', status: 'verified' }];
  for (const mock of [
    fake.rpc,
    fake.signUp,
    fake.resetPasswordForEmail,
    fake.updateUser,
    fake.signOut,
    fake.challengeAndVerify,
  ]) {
    mock.mockReset();
    mock.mockResolvedValue({ data: {}, error: null });
  }
});

describe('Aceite de convite', () => {
  beforeEach(() => {
    fake.rpc.mockImplementation((fn: string) =>
      Promise.resolve(
        fn === 'get_invite_preview'
          ? { data: { valid: true, tenant_name: 'Forno', role: 'staff' }, error: null }
          : { data: { tenant_slug: 'forno' }, error: null },
      ),
    );
  });

  const submitSignup = async () => {
    renderAt('/convite/tok-1', <AcceptInvitePage />, '/convite/:token');
    await screen.findByText('Convite para Forno');
    type(/Nome completo/, 'Ana');
    type(/E-mail do convite/, 'ana@exemplo.local');
    type(/Senha/, 'senha-segura-1');
    fireEvent.click(screen.getByRole('button', { name: /Criar conta/ }));
  };

  it('sem sessão após o cadastro, pede confirmação e não chama o aceite', async () => {
    fake.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await submitSignup();

    await screen.findByText(/abra o link/i);
    expect(fake.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({
          emailRedirectTo: `${window.location.origin}/convite/tok-1`,
        }),
      }),
    );
    expect(fake.rpc).not.toHaveBeenCalledWith('accept_tenant_invite', expect.anything());
  });

  it('com sessão imediata, aceita e carrega o novo vínculo antes de abrir o painel', async () => {
    fake.signUp.mockImplementation(() => {
      fake.session = { user: { id: 'u-ana', email: 'ana@exemplo.local' } };
      return Promise.resolve({ data: { session: fake.session }, error: null });
    });
    const defaultRpc = fake.rpc.getMockImplementation()!;
    fake.rpc.mockImplementation((fn: string) => {
      if (fn === 'accept_tenant_invite') {
        fake.memberships = [
          { tenant_id: 't-1', role: 'staff', tenants: { slug: 'forno' } },
        ];
      }
      return defaultRpc(fn);
    });

    await submitSignup();

    await screen.findByText('painel liberado');
  });
});

describe('Recuperação de senha', () => {
  it('pede o link com redirecionamento próprio e responde de forma neutra', async () => {
    renderAt('/recuperar-senha', <ForgotPasswordPage />);
    type(/E-mail/, 'dono@exemplo.local');
    fireEvent.click(screen.getByRole('button', { name: /Enviar link/ }));

    await screen.findByText(/Se existir uma conta/);
    expect(fake.resetPasswordForEmail).toHaveBeenCalledWith('dono@exemplo.local', {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });
  });

  it('sessão comum não libera a troca de senha', async () => {
    fake.session = { user: { id: 'u-1', email: 'dono@exemplo.local' } };
    renderAt('/redefinir-senha', <ResetPasswordPage />);

    await screen.findByText('Link inválido ou expirado');
    expect(screen.queryByLabelText(/Nova senha/)).not.toBeInTheDocument();
  });

  it('link de recuperação permite trocar a senha, passando por MFA quando exigido', async () => {
    fake.session = { user: { id: 'u-1', email: 'dono@exemplo.local' } };
    fake.updateUser
      .mockResolvedValueOnce({ data: {}, error: { code: 'insufficient_aal' } })
      .mockResolvedValue({ data: {}, error: null });
    renderAt('/redefinir-senha', <ResetPasswordPage />);
    await screen.findByText('Link inválido ou expirado');
    await emit('PASSWORD_RECOVERY');

    await screen.findByLabelText(/Nova senha/);
    type(/Nova senha/, 'nova-senha-123');
    type(/Repita a nova senha/, 'diferente-123');
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/ }));
    await screen.findByText('As senhas não conferem.');
    expect(fake.updateUser).not.toHaveBeenCalled();

    type(/Repita a nova senha/, 'nova-senha-123');
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/ }));
    await screen.findByLabelText(/Código de verificação/);
    type(/Código de verificação/, '123456');
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/ }));

    await screen.findByText('Senha atualizada');
    expect(fake.challengeAndVerify).toHaveBeenCalledWith({
      factorId: 'f-1',
      code: '123456',
    });
    expect(fake.signOut).toHaveBeenCalledWith({ scope: 'others' });
    await waitFor(() => expect(window.sessionStorage.length).toBe(0));
  });

  it('com dois fatores, identifica pelo nome, ordena por criação e verifica o escolhido', async () => {
    fake.session = {
      user: {
        id: 'u-1',
        email: 'dono@exemplo.local',
        user_metadata: { mfa_factor_names: { 'f-novo': 'Tablet' } },
      },
    };
    // Ordem invertida: a tela não pode depender da ordem do Auth.
    fake.factors = [
      { id: 'f-novo', status: 'verified', created_at: '2026-11-30T01:02:23Z' },
      { id: 'f-orig', status: 'verified', created_at: '2026-11-29T22:00:46Z' },
    ];
    fake.updateUser
      .mockResolvedValueOnce({ data: {}, error: { code: 'insufficient_aal' } })
      .mockResolvedValue({ data: {}, error: null });
    renderAt('/redefinir-senha', <ResetPasswordPage />);
    await screen.findByText('Link inválido ou expirado');
    await emit('PASSWORD_RECOVERY');
    await screen.findByLabelText(/Nova senha/);
    expect(screen.queryByLabelText('Autenticador')).toBeNull();

    type(/Nova senha/, 'nova-senha-123');
    type(/Repita a nova senha/, 'nova-senha-123');
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/ }));

    const select = await screen.findByLabelText<HTMLSelectElement>('Autenticador');
    expect(Array.from(select.options, (o) => o.text.replace(/ \(.*\)$/, ''))).toEqual([
      'Autenticador 1',
      'Tablet',
    ]);
    expect(select.value).toBe('f-orig');
    fireEvent.change(select, { target: { value: 'f-novo' } });
    type(/Código de verificação/, '654321');
    fireEvent.click(screen.getByRole('button', { name: /Salvar nova senha/ }));

    await screen.findByText('Senha atualizada');
    expect(fake.challengeAndVerify).toHaveBeenCalledExactlyOnceWith({
      factorId: 'f-novo',
      code: '654321',
    });
  });
});
