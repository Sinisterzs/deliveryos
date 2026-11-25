import { APP_CURRENCY, APP_LOCALE, APP_TIMEZONE } from '@/config/constants';

const brlFormatter = new Intl.NumberFormat(APP_LOCALE, {
  style: 'currency',
  currency: APP_CURRENCY,
});

const brDateTimeFormatter = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIMEZONE,
  dateStyle: 'short',
  timeStyle: 'short',
});

/**
 * Formata um valor monetário armazenado em centavos inteiros para BRL (pt-BR).
 */
export function formatCurrencyFromCents(cents: number): string {
  return brlFormatter.format(cents / 100);
}

/**
 * Formata data/hora para o fuso America/Sao_Paulo.
 */
export function formatDateTimeBR(date: Date | string): string {
  const parsed = typeof date === 'string' ? new Date(date) : date;
  return brDateTimeFormatter.format(parsed);
}

/**
 * Formata telefone brasileiro (10 ou 11 dígitos).
 */
export function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11) {
    return digits.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  }
  if (digits.length === 10) {
    return digits.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  }
  return raw;
}

/**
 * Formata CEP brasileiro (8 dígitos).
 */
export function formatCepBR(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) {
    return digits.replace(/^(\d{5})(\d{3})$/, '$1-$2');
  }
  return raw;
}
