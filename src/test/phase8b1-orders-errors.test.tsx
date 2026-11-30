import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminOrdersPage } from '@/features/admin/pages/AdminOrdersPage';
import {
  mapOrderMutationError,
  ordersRefetchInterval,
} from '@/features/admin/lib/orders-reliability';

const backend = vi.hoisted(() => ({
  failing: true,
  rows: [] as Record<string, unknown>[],
}));

vi.mock('@/lib/supabase', () => {
  // Construtor encadeável que resolve como o PostgREST ({ data, count, error }).
  const builder = () => {
    let active = false;
    const query: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown) =>
        resolve(
          backend.failing
            ? { data: null, count: null, error: { message: 'Failed to fetch' } }
            : {
                data: active ? backend.rows : [],
                count: 0,
                error: null,
              },
        ),
    };
    for (const method of ['select', 'eq', 'order', 'limit', 'or', 'gte', 'abortSignal', 'range']) {
      query[method] = () => query;
    }
    query.in = (_column: string, statuses: string[]) => {
      active = statuses.includes('pending_confirmation');
      return query;
    };
    return query;
  };
  const channel = { on: () => channel, subscribe: () => channel };
  const client = {
    from: builder,
    channel: () => channel,
    removeChannel: vi.fn(),
  };
  return { getSupabaseClient: () => client };
});

vi.mock('@/features/admin/admin-context', () => ({
  useAdminContext: () => ({ tenant: { id: 'ten-1', name: 'Loja', slug: 'loja' } }),
}));

vi.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 'u-1' }, refreshUserDetails: vi.fn() }),
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AdminOrdersPage />
    </QueryClientProvider>,
  );
}

const order = {
  id: 'o-1',
  order_number: 7,
  version: 1,
  status: 'pending_confirmation',
  created_at: new Date().toISOString(),
  customer_name: 'Maria Teste',
  fulfillment_type: 'pickup',
  total_cents: 5000,
  viewed_at: null,
  estimated_delivery_minutes: null,
  order_items: [],
};

describe('Central de Pedidos — falhas de consulta', () => {
  beforeEach(() => {
    backend.failing = true;
    backend.rows = [order];
  });

  it('falha na primeira carga mostra erro, nunca "Nenhum pedido", e permite repetir', async () => {
    renderPage();

    await screen.findByText('Não foi possível carregar os pedidos.');
    expect(screen.queryByText('Nenhum pedido')).not.toBeInTheDocument();
    expect(screen.getByTestId('orders-connection-status')).toHaveTextContent(
      'Falha na sincronização',
    );

    backend.failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await screen.findByText('Maria Teste');
    expect(
      screen.queryByText('Não foi possível carregar os pedidos.'),
    ).not.toBeInTheDocument();
    // Pedido já existente na primeira carga bem-sucedida não é anunciado como novo.
    expect(screen.queryByText(/Novo pedido #7/)).not.toBeInTheDocument();
  });

  it('falha na atualização mantém os pedidos na tela e avisa que estão desatualizados', async () => {
    backend.failing = false;
    renderPage();
    await screen.findByText('Maria Teste');

    backend.failing = true;
    fireEvent.click(screen.getByRole('button', { name: /Sincronizar/ }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('pode estar desatualizada'),
    );
    expect(screen.getByText('Maria Teste')).toBeInTheDocument();
  });

  it('insiste a cada 5 s após erro e trata resposta perdida como conflito', () => {
    expect(ordersRefetchInterval('error', 30_000)).toBe(5_000);
    expect(ordersRefetchInterval('success', 30_000)).toBe(30_000);
    expect(ordersRefetchInterval('error', false)).toBe(false);
    expect(mapOrderMutationError('TypeError: Failed to fetch')).toMatchObject({
      isConflict: true,
      text: expect.stringContaining('Falha de conexão'),
    });
  });
});
