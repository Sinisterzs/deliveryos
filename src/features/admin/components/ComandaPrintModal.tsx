import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { PAYMENT_METHOD_LABELS } from '@/config/constants';
import { formatCurrencyFromCents, formatDateTimeBR } from '@/lib/format';
import type { AdminOrderRow } from '@/features/admin/lib/analytics';

interface ComandaPrintModalProps {
  order: AdminOrderRow | null;
  tenantName: string;
  onClose: () => void;
}

export function ComandaPrintModal({
  order,
  tenantName,
  onClose,
}: ComandaPrintModalProps) {
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm');

  if (!order) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pré-visualização de comanda"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-[#2a2a32] bg-[#16161a] text-[#f8f5f0]">
        <div className="no-print flex items-center justify-between border-b border-[#2a2a32] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold">Comanda Térmica</span>
            <div className="flex rounded border border-[#2a2a32] bg-[#0c0c0e] p-0.5 text-xs">
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`rounded px-2 py-0.5 font-semibold ${
                    paperWidth === w ? 'bg-[#dc2626] text-white' : 'text-[#a1a1aa]'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar comanda"
            className="rounded p-1.5 text-[#a1a1aa] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-zinc-900 p-4">
          <div
            className={`comanda-print-area mx-auto bg-white p-4 font-mono text-xs text-black shadow ${
              paperWidth === '58mm' ? 'comanda-58mm max-w-[58mm]' : 'comanda-80mm max-w-[80mm]'
            }`}
          >
            <div className="border-b border-dashed border-black pb-2 text-center">
              <p className="text-sm font-bold uppercase">{tenantName}</p>
              <p className="font-bold">PEDIDO #{order.order_number}</p>
              <p>{formatDateTimeBR(order.created_at)}</p>
            </div>

            <div className="border-b border-dashed border-black py-2">
              <p>
                <strong>Tipo:</strong>{' '}
                {order.fulfillment_type === 'delivery' ? 'ENTREGA' : 'RETIRADA'}
              </p>
              <p>
                <strong>Cliente:</strong> {order.customer_name}
              </p>
              <p>
                <strong>Fone:</strong> {order.customer_phone}
              </p>
              {order.fulfillment_type === 'delivery' ? (
                <p>
                  <strong>End.:</strong> {order.delivery_street},{' '}
                  {order.delivery_number} - {order.delivery_neighborhood}
                  {order.delivery_complement ? ` (${order.delivery_complement})` : ''}
                </p>
              ) : null}
            </div>

            <div className="border-b border-dashed border-black py-2 space-y-1.5">
              {(order.order_items ?? []).map((item) => (
                <div key={item.id}>
                  <div className="flex justify-between font-bold">
                    <span>
                      {item.quantity}x {item.item_name}
                    </span>
                    <span>{formatCurrencyFromCents(item.total_price_cents)}</span>
                  </div>
                  {item.notes ? <p>Obs: {item.notes}</p> : null}
                </div>
              ))}
            </div>

            {order.notes ? (
              <div className="border-b border-dashed border-black py-2">
                <p>
                  <strong>OBS GERAL:</strong> {order.notes}
                </p>
              </div>
            ) : null}

            <div className="space-y-0.5 pt-2">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>{formatCurrencyFromCents(order.subtotal_cents)}</span>
              </div>
              {order.discount_cents > 0 ? (
                <div className="flex justify-between">
                  <span>Desconto:</span>
                  <span>-{formatCurrencyFromCents(order.discount_cents)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span>Entrega:</span>
                <span>{formatCurrencyFromCents(order.delivery_fee_cents)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold">
                <span>TOTAL:</span>
                <span>{formatCurrencyFromCents(order.total_cents)}</span>
              </div>
              <p className="pt-1">
                <strong>Pgto:</strong> {PAYMENT_METHOD_LABELS[order.payment_method]}
              </p>
              {order.change_for_cents ? (
                <p>
                  <strong>Troco p/:</strong>{' '}
                  {formatCurrencyFromCents(order.change_for_cents)}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="no-print flex items-center justify-between gap-3 border-t border-[#2a2a32] px-4 py-3">
          <span className="text-[11px] text-[#a1a1aa]">
            Abre o diálogo de impressão do navegador.
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir / Reimprimir</span>
          </button>
        </div>
      </div>
    </div>
  );
}
