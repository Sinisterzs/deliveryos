import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/auth-context';
import { MfaFactorNames } from '@/features/auth/components/MfaFactorNames';
import { labelFactors } from '@/features/auth/mfa-factors';

const original = { id: 'f-orig', status: 'verified', created_at: '2026-11-29T22:00:46.5Z' };
const novo = { id: 'f-novo', status: 'verified', created_at: '2026-11-30T01:02:23Z' };

const fake = vi.hoisted(() => ({
  metadata: {} as Record<string, unknown>,
  updateUser: vi.fn(() => Promise.resolve({ error: null })),
}));

vi.mock('@/lib/supabase', () => {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }),
  };
  const client = {
    from: () => query,
    auth: {
      getSession: () =>
        Promise.resolve({
          data: { session: { user: { id: 'u-1', user_metadata: fake.metadata } } },
        }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      updateUser: fake.updateUser,
      mfa: {
        getAuthenticatorAssuranceLevel: () =>
          Promise.resolve({ data: { currentLevel: 'aal2' } }),
        // Ordem invertida de propósito: o Auth não garante nenhuma.
        listFactors: () => Promise.resolve({ data: { totp: [novo, original] } }),
      },
    },
  };
  return { getSupabaseClient: () => client };
});

const open = () =>
  render(
    <AuthProvider>
      <MfaFactorNames inputClass="" mutedClass="" />
    </AuthProvider>,
  );

beforeEach(() => {
  fake.metadata = {};
  fake.updateUser.mockClear();
});

describe('identificação dos autenticadores', () => {
  const input = [
    { id: 'b', createdAt: novo.created_at },
    { id: 'a', createdAt: original.created_at },
  ];

  it('numera pela data de criação em qualquer ordem de entrada', () => {
    for (const factors of [input, [...input].reverse()]) {
      expect(labelFactors(factors, {}).map((f) => `${f.id}=${f.label}`)).toEqual([
        'a=Autenticador 1',
        'b=Autenticador 2',
      ]);
    }
  });

  it('usa o nome salvo e ignora metadado inválido', () => {
    const labels = (metadata: unknown) =>
      labelFactors(input, metadata).map((f) => f.label);
    expect(labels({ mfa_factor_names: { b: ' Tablet ', a: 7 } })).toEqual([
      'Autenticador 1',
      'Tablet',
    ]);
    expect(labels({ mfa_factor_names: 'x' })).toEqual(['Autenticador 1', 'Autenticador 2']);
  });

  it('salva o nome sem perder os demais e sem tocar nos fatores', async () => {
    fake.metadata = { mfa_factor_names: { 'f-orig': 'Celular' } };
    open();
    fireEvent.change(await screen.findByLabelText('Nome de Autenticador 2'), {
      target: { value: ' Tablet ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome de Autenticador 2' }));
    await waitFor(() =>
      expect(fake.updateUser).toHaveBeenCalledWith({
        data: { mfa_factor_names: { 'f-orig': 'Celular', 'f-novo': 'Tablet' } },
      }),
    );
  });

  it.each(['celular', 'Autenticador 1'])('recusa o nome ambíguo "%s"', async (name) => {
    fake.metadata = { mfa_factor_names: { 'f-orig': 'Celular' } };
    open();
    fireEvent.change(await screen.findByLabelText('Nome de Autenticador 2'), {
      target: { value: name },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nome de Autenticador 2' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(fake.updateUser).not.toHaveBeenCalled();
  });
});
