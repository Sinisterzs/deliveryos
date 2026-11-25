import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BusinessHoursEditor } from '@/features/admin/components/BusinessHoursEditor';
import { FlavorPricesMatrix } from '@/features/admin/components/FlavorPricesMatrix';

describe('Fase 8A UI Components', () => {
  it('exibe badge de virada de meia-noite e bloqueia edição para operador (read-only)', () => {
    render(
      <BusinessHoursEditor
        tenantId="t1"
        hours={[
          {
            id: 'h1',
            tenant_id: 't1',
            day_of_week: 5,
            opens_at: '18:30:00',
            closes_at: '01:00:00',
            is_closed: false,
            created_at: '',
            updated_at: '',
          },
        ]}
        canManageCatalog={false}
        surfaceClass=""
        mutedClass=""
        inputClass=""
        onSaved={async () => {}}
      />,
    );

    expect(screen.getByText('Atravessa meia-noite')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Salvar horários/i })).toBeNull();
  });

  it('sinaliza alterações não salvas na matriz de preços', () => {
    render(
      <FlavorPricesMatrix
        tenantId="t1"
        flavors={[
          {
            id: 'f1',
            tenant_id: 't1',
            slug: 'calabresa',
            name: 'Calabresa',
            description: '',
            flavor_type: 'savory',
            category_label: 'Tradicional',
            image_url: '',
            price_source: 'demo_estimated',
            sort_order: 1,
            is_available: true,
            created_at: '',
            updated_at: '',
          },
        ]}
        sizes={[
          {
            id: 's1',
            tenant_id: 't1',
            slug: 'media',
            name: 'Média',
            diameter_cm: 30,
            slices: 6,
            max_flavors: 2,
            starting_price_cents: 6000,
            price_source: 'demo_estimated',
            sort_order: 1,
            is_available: true,
            created_at: '',
            updated_at: '',
          },
        ]}
        flavorPrices={[]}
        canManageCatalog={true}
        surfaceClass=""
        mutedClass=""
        inputClass=""
        onSaved={vi.fn(async () => {})}
      />,
    );

    const input = screen.getByLabelText('Preço Calabresa Média');
    fireEvent.change(input, { target: { value: '68,00' } });
    expect(screen.getByText('Alterações não salvas')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Salvar matriz/i }),
    ).toBeEnabled();
  });
});
