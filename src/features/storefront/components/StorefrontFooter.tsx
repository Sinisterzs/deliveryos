import { Clock, MapPin, Phone } from 'lucide-react';
import { APP_NAME } from '@/config/constants';
import type { TenantStorefrontData } from '@/types/domain';

interface StorefrontFooterProps {
  storefront: TenantStorefrontData;
}

export function StorefrontFooter({ storefront }: StorefrontFooterProps) {
  const { tenant, address, hours, contact } = storefront;

  return (
    <footer className="mt-auto border-t border-[var(--tenant-border)] bg-[var(--tenant-surface)] pb-20 md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-xs text-[var(--tenant-text-muted)] sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-2">
          <p className="text-sm font-bold text-[var(--tenant-text)]">
            {tenant.name}
          </p>
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--tenant-primary)]" />
            <span>{address.fullFormatted}</span>
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-bold text-[var(--tenant-text)]">
            Horário e Atendimento
          </p>
          <p className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--tenant-primary)]" />
            <span>Todos os dias: {hours.displayLabel}</span>
          </p>
          <p className="flex items-center gap-2">
            <Phone className="h-3.5 w-3.5 shrink-0 text-[var(--tenant-primary)]" />
            <span>{contact.phoneDisplay}</span>
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-bold text-[var(--tenant-text)]">
            Privacidade e Plataforma
          </p>
          <p>
            Seus dados de entrega são utilizados exclusivamente para processar e
            acompanhar o pedido (LGPD).
          </p>
          <p className="text-[11px]">
            Ambiente demonstrativo • Plataforma {APP_NAME}
          </p>
        </div>
      </div>
    </footer>
  );
}
