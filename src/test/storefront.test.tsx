import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppProviders } from '@/app/providers';
import { AppRoutes } from '@/app/router';
import { useCartStore } from '@/stores/cart-store';

function renderStorefront(path = '/loja/campos-pizza') {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('Storefront Campos Pizza (Fase 2)', () => {
  beforeEach(() => {
    useCartStore.setState({ cartsByTenant: {} });
  });

  it('exibe identidade, endereço, horário e preços confirmados sem jargão técnico', () => {
    renderStorefront();

    expect(screen.getAllByText(/Campos Pizza/i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        /Rua Padre André Aneza, 234 — Lídia Duarte, Camboriú\/SC/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/18h30 às 00h/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/R\$\s*110,00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/R\$\s*45,00/).length).toBeGreaterThan(0);

    expect(screen.queryByText(/Fase 2/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/America\/Sao_Paulo/i)).not.toBeInTheDocument();
  });

  it('filtra produtos pela busca sem depender de acentuação', async () => {
    const user = userEvent.setup();
    renderStorefront();

    const searchInput = screen.getByPlaceholderText(
      /Buscar pizzas, sabores, combos ou bebidas/i,
    );
    await user.type(searchInput, 'agua');

    expect(
      screen.getByText(/Água Mineral com Gás 500ml/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Calabresa/i)).not.toBeInTheDocument();
  });

  it('atualiza a prévia visual da pizza dividida e orienta sabores restantes', async () => {
    const user = userEvent.setup();
    renderStorefront();

    await user.click(screen.getByRole('button', { name: 'Montar pizza' }));

    const dialog = screen.getByRole('dialog', { name: /Monte sua Pizza/i });
    expect(dialog).toBeInTheDocument();

    expect(
      within(dialog).getByText(/Escolha pelo menos 1 sabor \(até 2\)/i),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Calabresa/i }));
    expect(
      within(dialog).getByText(/Você ainda pode escolher mais 1 sabor/i),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /^Mussarela/i }));
    expect(
      within(dialog).getByText(/Todos os 2 sabores escolhidos/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('img', {
        name: /Prévia visual da pizza Média com 2 sabores selecionados/i,
      }),
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: /Adicionar ao carrinho/i }),
    );

    expect(
      screen.queryByRole('dialog', { name: /Monte sua Pizza/i }),
    ).not.toBeInTheDocument();

    expect(
      useCartStore.getState().getTenantItems('campos-pizza'),
    ).toHaveLength(1);
  });
});
