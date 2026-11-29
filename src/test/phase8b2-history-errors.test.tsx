import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminHistoryPage } from '@/features/admin/pages/AdminHistoryPage';

const backend = vi.hoisted(() => ({ failing: true }));

vi.mock('@/lib/supabase', () => {
  // Construtor encadeável que resolve como o PostgREST ({ data, count, error }).
  const builder = () => {
    const query: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown) =>
        resolve(
          backend.failing
            ? { data: null, count: null, error: { message: 'Failed to fetch' } }
            : {
                data: [
                  {
                    id: 'o-1',
                    order_number: 7,
                    status: 'delivered',
                    created_at: '2026-11-29T12:00:00Z',
                    customer_name: 'Maria Teste',
                    payment_method: 'cash',
                    total_cents: 5000,
                  },
                ],
                count: 1,
                error: null,
              },
        ),
    };
    for (const method of ['select', 'eq', 'order', 'range', 'gte']) {
      query[method] = () => query;
    }
    return query;
  };
  return { getSupabaseClient: () => ({ from: builder }) };
});

vi.mock('@/features/admin/admin-context', () => ({
  useAdminContext: () => ({
    tenant: { id: 'ten-1', name: 'Loja', slug: 'loja' },
    canExportPii: true,
  }),
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AdminHistoryPage />
    </QueryClientProvider>,
  );
  return client;
}

describe('Histórico de Pedidos — falhas de consulta', () => {
  beforeEach(() => {
    backend.failing = true;
  });

  it('falha na carga mostra erro, bloqueia o CSV e permite repetir', async () => {
    renderPage();

    await screen.findByText('Não foi possível carregar o histórico.');
    expect(screen.queryByText('Nenhum pedido encontrado.')).not.toBeInTheDocument();
    expect(screen.queryByText(/0 pedidos/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar CSV' })).toBeDisabled();

    backend.failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await screen.findByText('Maria Teste');
    expect(screen.getByText('Página 1 de 1 (1 pedidos)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar CSV' })).toBeEnabled();
  });

  it('falha na atualização mantém a lista e avisa que está desatualizada', async () => {
    backend.failing = false;
    const client = renderPage();
    await screen.findByText('Maria Teste');

    backend.failing = true;
    await client.refetchQueries();

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('pode estar desatualizada'),
    );
    expect(screen.getByText('Maria Teste')).toBeInTheDocument();
  });
});
