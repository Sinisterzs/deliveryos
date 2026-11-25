import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProviders } from '@/app/providers';
import { AppRoutes } from '@/app/router';

function renderRoute(path: string) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('AppRoutes', () => {
  it.each([
    ['/loja/campos-pizza', /Combo Super Gigante \+ Brotinho Doce/i],
    ['/loja/campos-pizza/cardapio', /Cardápio — Campos Pizza/i],
    ['/loja/campos-pizza/carrinho', /Carrinho de Compras/i],
    ['/loja/campos-pizza/checkout', /Nenhum item para finalizar/i],
    ['/loja/campos-pizza/pedido/tok_demo_123', /Confirmado/i],
    ['/login', /Acesso Administrativo/i],
    ['/admin/campos-pizza', /Acesso Administrativo/i],
    ['/superadmin', /Acesso Administrativo/i],
    ['/rota-inexistente', /Página não encontrada/i],
  ])('renderiza a rota %s corretamente', async (path, headingPattern) => {
    renderRoute(path);
    const headings = await screen.findAllByRole('heading', {
      name: headingPattern,
    });
    expect(headings.length).toBeGreaterThan(0);
  });
});
