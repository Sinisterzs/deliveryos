import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';
import { env } from '@/config/env';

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
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <Link
          to={`/loja/${env.VITE_DEFAULT_TENANT_SLUG}`}
          className="inline-flex min-h-[40px] items-center rounded-lg bg-[var(--tenant-primary)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[var(--tenant-primary-hover)]"
        >
          Ir para o cardápio demonstrativo
        </Link>
        <Link
          to="/"
          className="inline-flex min-h-[40px] items-center rounded-lg border border-[var(--tenant-border)] px-4 py-2 text-sm font-semibold text-[var(--tenant-text)] transition hover:border-[var(--tenant-primary)]"
        >
          Página inicial
        </Link>
      </div>
    </div>
  );
}
