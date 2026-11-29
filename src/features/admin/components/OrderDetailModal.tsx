import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import { ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '@/config/constants';
import { formatCurrencyFromCents, formatDateTimeBR } from '@/lib/format';
import type { AdminOrderRow } from '@/features/admin/lib/analytics';
import type { OrderStatus } from '@/types/domain';

interface OrderDetailModalProps {
  order: AdminOrderRow | null;
  onClose: () => void;
  onTransition: (
    order: AdminOrderRow,
    toStatus: OrderStatus,
    note?: string,
    estimatedMinutes?: number,
  ) => Promise<void>;
  onConfirmPayment?: (order: AdminOrderRow) => Promise<void>;
  onPrint: (order: AdminOrderRow) => void;
  isMutating?: boolean;
  disabledOffline?: boolean;
}

export function OrderDetailModal({
  order,
  onClose,
  onTransition,
  onConfirmPayment,
  onPrint,
  isMutating = false,
  disabledOffline = false,
}: OrderDetailModalProps) {
  const [etaMinutes, setEtaMinutes] = useState('45');
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelBox, setShowCancelBox] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!order) return null;

  const isLocked = busy || isMutating || disabledOffline;

  const fullAddress =
    order.fulfillment_type === 'delivery'
      ? [
          order.delivery_street,
          order.delivery_number,
          order.delivery_neighborhood,
          order.delivery_complement,
          order.delivery_cep,
        ]
          .filter(Boolean)
          .join(', ')
      : 'Retirada no estabelecimento';

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress)}`;
  const phoneDigits = order.customer_phone.replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/55${phoneDigits}?text=${encodeURIComponent(
    `Olá ${order.customer_name}, sobre o seu pedido #${order.order_number}...`,
  )}`;

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(fullAddress);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const runTransition = async (
    toStatus: OrderStatus,
    note?: string,
    eta?: number,
  ) => {
    setBusy(true);
    try {
      await onTransition(order, toStatus, note, eta);
      setShowCancelBox(false);
      setCancelReason('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes do pedido #${order.order_number}`}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#2a2a32] bg-[#16161a] text-[#f8f5f0]">
        <div className="flex items-center justify-between border-b border-[#2a2a32] px-5 py-4">
          <div>
            <span className="font-mono text-xs text-[#a1a1aa]">
              Pedido #{order.order_number} • {formatDateTimeBR(order.created_at)}
            </span>
            <h2 className="text-lg font-bold">
              {ORDER_STATUS_LABELS[order.status]}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPrint(order)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2a32] bg-[#202026] px-3 py-2 text-xs font-semibold hover:border-[#dc2626]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir comanda</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes"
              className="rounded-lg p-2 text-[#a1a1aa] hover:bg-[#202026] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
          {/* Cliente e Endereço */}
          <div className="grid gap-4 rounded-lg border border-[#2a2a32] bg-[#0c0c0e] p-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase text-[#a1a1aa]">
                Cliente
              </p>
              <p className="mt-1 font-semibold">{order.customer_name}</p>
              <p className="text-xs text-[#a1a1aa]">{order.customer_phone}</p>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Chamar no WhatsApp</span>
              </a>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase text-[#a1a1aa]">
                {order.fulfillment_type === 'delivery' ? 'Entrega' : 'Retirada'}
              </p>
              <p className="mt-1 text-xs leading-relaxed">{fullAddress}</p>
              {order.delivery_reference ? (
                <p className="mt-1 text-xs text-[#a1a1aa]">
                  Ref.: {order.delivery_reference}
                </p>
              ) : null}
              {order.fulfillment_type === 'delivery' ? (
                <div className="mt-2 flex flex-wrap gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleCopyAddress()}
                    className="inline-flex items-center gap-1 font-semibold text-[#dc2626] hover:underline"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? 'Copiado!' : 'Copiar endereço'}</span>
                  </button>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#a1a1aa] hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Ver no mapa</span>
                  </a>
                </div>
              ) : null}
            </div>
          </div>

          {/* Itens */}
          <div>
            <h3 className="text-xs font-semibold uppercase text-[#a1a1aa]">
              Itens do pedido
            </h3>
            <ul className="mt-2 space-y-2">
              {(order.order_items ?? []).map((item) => (
                <li
                  key={item.id}
                  className="flex justify-between gap-3 rounded-lg border border-[#2a2a32] bg-[#0c0c0e] p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-sm">
                      {item.quantity}x {item.item_name}
                    </p>
                    {item.item_description ? (
                      <p className="text-[#a1a1aa]">{item.item_description}</p>
                    ) : null}
                    {item.notes ? (
                      <p className="mt-1 italic text-amber-300">
                        Obs.: {item.notes}
                      </p>
                    ) : null}
                  </div>
                  <span className="font-bold tabular-nums">
                    {formatCurrencyFromCents(item.total_price_cents)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pagamento e Totais */}
          <div className="rounded-lg border border-[#2a2a32] bg-[#0c0c0e] p-4 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#a1a1aa]">Pagamento</span>
              <span className="font-semibold">
                {PAYMENT_METHOD_LABELS[order.payment_method]}
                {order.change_for_cents
                  ? ` (Troco p/ ${formatCurrencyFromCents(order.change_for_cents)})`
                  : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#a1a1aa]">Subtotal</span>
              <span className="tabular-nums">
                {formatCurrencyFromCents(order.subtotal_cents)}
              </span>
            </div>
            {order.discount_cents > 0 ? (
              <div className="flex justify-between text-emerald-400">
                <span>Desconto</span>
                <span className="tabular-nums">
                  - {formatCurrencyFromCents(order.discount_cents)}
                </span>
              </div>
            ) : null}
            <div className="flex justify-between">
              <span className="text-[#a1a1aa]">Taxa de entrega</span>
              <span className="tabular-nums">
                {formatCurrencyFromCents(order.delivery_fee_cents)}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#2a2a32] pt-2 text-base font-extrabold">
              <span>Total</span>
              <span className="tabular-nums">
                {formatCurrencyFromCents(order.total_cents)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2">
              <span className="text-[#a1a1aa]">Recebimento</span>
              {order.payment_confirmed_at ? (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
                  Pagamento confirmado
                </span>
              ) : order.status !== 'cancelled' && onConfirmPayment ? (
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onConfirmPayment(order);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  Confirmar pagamento recebido
                </button>
              ) : (
                <span className="text-[#a1a1aa]">Pendente de confirmação</span>
              )}
            </div>
          </div>

          {/* Ações de Status */}
          {order.status !== 'delivered' && order.status !== 'cancelled' ? (
            <div className="space-y-3 border-t border-[#2a2a32] pt-4">
              {disabledOffline ? (
                <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  Sem conexão com a internet. Ações bloqueadas até a sincronização ser restabelecida.
                </p>
              ) : null}
              {order.status === 'pending_confirmation' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs text-[#a1a1aa]">
                    Previsão (min):
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={etaMinutes}
                      onChange={(e) => setEtaMinutes(e.target.value)}
                      className="ml-2 w-16 rounded border border-[#2a2a32] bg-[#0c0c0e] px-2 py-1 text-xs text-white"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      void runTransition(
                        'confirmed',
                        'Pedido aceito pelo estabelecimento.',
                        Number(etaMinutes) || 45,
                      )
                    }
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Aceitar pedido
                  </button>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {order.status === 'confirmed' ? (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      void runTransition('preparing', 'Iniciado preparo.')
                    }
                    className="rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c] disabled:opacity-50"
                  >
                    Iniciar preparação
                  </button>
                ) : null}

                {order.status === 'preparing' ? (
                  order.fulfillment_type === 'pickup' ? (
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() =>
                        void runTransition(
                          'ready_for_pickup',
                          'Pronto para retirada.',
                        )
                      }
                      className="rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c] disabled:opacity-50"
                    >
                      Marcar pronto para retirada
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() =>
                        void runTransition(
                          'out_for_delivery',
                          'Saiu para entrega.',
                        )
                      }
                      className="rounded-lg bg-[#dc2626] px-4 py-2 text-xs font-semibold text-white hover:bg-[#b91c1c] disabled:opacity-50"
                    >
                      Despachar entrega
                    </button>
                  )
                ) : null}

                {order.status === 'ready_for_pickup' ||
                order.status === 'out_for_delivery' ? (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      void runTransition('delivered', 'Pedido concluído.')
                    }
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Concluir pedido
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => setShowCancelBox((v) => !v)}
                  className="rounded-lg border border-[#dc2626]/60 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-[#dc2626]/15 disabled:opacity-50"
                >
                  Recusar / Cancelar
                </button>
              </div>

              {showCancelBox ? (
                <div className="space-y-2 rounded-lg border border-[#dc2626]/40 bg-[#0c0c0e] p-3">
                  <label className="block text-xs font-medium text-[#a1a1aa]">
                    Motivo do cancelamento (obrigatório)
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Ex.: Fora da área de entrega ou item esgotado"
                    className="w-full rounded border border-[#2a2a32] bg-[#16161a] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={isLocked || cancelReason.trim().length < 3}
                    onClick={() =>
                      void runTransition('cancelled', cancelReason.trim())
                    }
                    className="rounded bg-[#dc2626] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                  >
                    Confirmar cancelamento
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
