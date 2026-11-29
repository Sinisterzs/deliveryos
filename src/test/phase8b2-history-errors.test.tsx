import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminHistoryPage } from '@/features/admin/pages/AdminHistoryPage';

const backend = vi.hoisted(() => ({
  failing: true,
  row: {} as Record<string, unknown>,
  rpc: vi.fn(),
}));

vi.mock('@/lib/supabase', () => {
  // Construtor encadeável que resolve como o PostgREST ({ data, count, error }).
  const builder = () => {
    const query: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown) =>
        resolve(
          backend.failing
            ? { data: null, count: null, error: { message: 'Failed to fetch' } }
            : {
                data: [backend.row],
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
  return { getSupabaseClient: () => ({ from: builder, rpc: backend.rpc }) };
});

vi.mock('@/features/admin/admin-context', () => ({
  useAdminContext: () => ({
    tenant: { id: 'ten-1', name: 'Loja', slug: 'loja' },
    canExportPii: true,
  }),
}));

vi.mock('@/features/auth/auth-context', () => ({
  useAuth: () => ({ refreshUserDetails: vi.fn() }),
}));

const delivered = {
  id: 'o-1',
  order_number: 7,
  version: 1,
  status: 'delivered',
  created_at: '2026-11-29T12:00:00Z',
  customer_name: 'Maria Teste',
  customer_phone: '47999990000',
  fulfillment_type: 'pickup',
  payment_method: 'cash',
  subtotal_cents: 5000,
  discount_cents: 0,
  delivery_fee_cents: 0,
  total_cents: 5000,
  order_items: [],
};
const pending = { ...delivered, status: 'pending_confirmation' };

async function openOrder() {
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Ver' }));
}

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
    backend.row = delivered;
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

describe('Histórico de Pedidos — ações do detalhe', () => {
  beforeEach(() => {
    backend.failing = false;
    backend.row = pending;
    backend.rpc.mockReset();
  });

  it('aceitar o pedido chama a RPC com a versão e fecha o detalhe', async () => {
    backend.rpc.mockResolvedValue({ data: {}, error: null });
    await openOrder();

    fireEvent.click(screen.getByRole('button', { name: 'Aceitar pedido' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(backend.rpc).toHaveBeenCalledWith('transition_order_status', {
      p_order_id: 'o-1',
      p_to_status: 'confirmed',
      p_expected_version: 1,
      p_note: 'Pedido aceito pelo estabelecimento.',
      p_estimated_minutes: 45,
    });
  });

  it('conflito avisa o operador e mostra o status atual do pedido', async () => {
    backend.rpc.mockImplementation(async () => {
      backend.row = { ...pending, status: 'confirmed', version: 2 };
      return { data: null, error: { message: 'CONCURRENT_MODIFICATION' } };
    });
    await openOrder();

    fireEvent.click(screen.getByRole('button', { name: 'Aceitar pedido' }));

    await screen.findByRole('button', { name: 'Iniciar preparação' });
    expect(screen.getByRole('alert')).toHaveTextContent('alterado por outro operador');
  });
});
