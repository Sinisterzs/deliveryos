import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';

interface TenantNotFoundStateProps {
  slug: string;
}

export function TenantNotFoundState({ slug }: TenantNotFoundStateProps) {
  return (
    <div className="mx-auto my-12 max-w-md rounded-lg border border-[var(--tenant-border)] bg-[var(--tenant-surface)] p-6 text-center">
      <Store className="mx-auto h-8 w-8 text-[var(--tenant-primary)]" />
      <h1 className="mt-3 text-xl font-bold">Estabelecimento não encontrado</h1>
      <p className="mt-2 text-sm text-[var(--tenant-text-muted)]">
        Não encontramos uma loja ativa para o identificador{' '}
        <span className="font-mono text-[var(--tenant-text)]">{slug}</span>.
      </p>
      <Link
        to="/loja/campos-pizza"
        className="mt-5 inline-flex min-h-[40px] items-center rounded-lg bg-[var(--tenant-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
      >
        Ir para Campos Pizza
      </Link>
    </div>
  );
}
