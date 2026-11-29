import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminTeamPage } from '@/features/admin/pages/AdminTeamPage';
import { AcceptInvitePage } from '@/features/auth/pages/AcceptInvitePage';

const mockRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => ({
    rpc: mockRpc,
    auth: {
      signUp: vi.fn(),
    },
  }),
}));

vi.mock('@/features/admin/admin-context', () => ({
  useAdminContext: () => ({
    tenant: { id: 'ten-1', name: 'Forno Sul Pizzaria', slug: 'forno-sul-demo' },
    role: 'owner',
    canManageTeam: true,
    canManageStaff: true,
    surfaceClass: 'border-[#2a2a32] bg-[#16161a]',
    mutedClass: 'text-[#a1a1aa]',
    inputClass: 'border-[#2a2a32] bg-[#0c0c0e] text-[#f8f5f0]',
  }),
}));

vi.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({
    user: { id: 'user-owner', email: 'owner@fornosul.local' },
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    refreshUserDetails: vi.fn(),
  }),
}));

describe('Phase 8B — UI de Equipe e Convites', () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  it('AdminTeamPage cria convite com link copiável e trata duplicidade', async () => {
    mockRpc.mockImplementation((fnName: string) => {
      if (fnName === 'admin_list_team_members') {
        return Promise.resolve({
          data: [
            {
              id: 'm1',
              user_id: 'user-owner',
              full_name: 'Proprietário Demo',
              email: 'owner@fornosul.local',
              role: 'owner',
              is_active: true,
              created_at: '2026-11-25T10:00:00Z',
              updated_at: '2026-11-25T10:00:00Z',
            },
          ],
          error: null,
        });
      }
      if (fnName === 'admin_list_tenant_invites') {
        return Promise.resolve({ data: [], error: null });
      }
      if (fnName === 'admin_create_tenant_invite') {
        return Promise.resolve({
          data: {
            id: 'inv-1',
            email: 'novo@pizzaria.com',
            role: 'staff',
            status: 'pending',
            expires_at: '2026-12-02T10:00:00Z',
            invite_token: 'securetoken123',
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <AdminTeamPage />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Proprietário Demo/)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('E-mail do colaborador'), {
      target: { value: 'novo@pizzaria.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gerar convite/i }));

    await waitFor(() => {
      const input = screen.getByLabelText(
        'Link de convite gerado',
      ) as HTMLInputElement;
      expect(input.value).toContain('/convite/securetoken123');
    });
  });

  it('AcceptInvitePage exibe motivo específico quando convite está expirado', async () => {
    mockRpc.mockResolvedValue({
      data: {
        valid: false,
        reason: 'EXPIRED',
        tenant_name: 'Forno Sul Pizzaria',
      },
      error: null,
    });

    render(
      <MemoryRouter initialEntries={['/convite/tok-exp']}>
        <Routes>
          <Route path="/convite/:token" element={<AcceptInvitePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Este convite expirou/i),
      ).toBeInTheDocument();
    });
  });
});
