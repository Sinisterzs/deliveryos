export interface BusinessHourDraft {
  day_of_week: number;
  opens_at: string;
  closes_at: string;
  is_closed: boolean;
}

export const DAY_NAMES_PT = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
] as const;

export function normalizeTimeHHMM(raw: string): string {
  return raw.slice(0, 5);
}

function toMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(normalizeTimeHHMM(hhmm));
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

export function isOvernightInterval(opensAt: string, closesAt: string): boolean {
  const openMin = toMinutes(opensAt);
  const closeMin = toMinutes(closesAt);
  if (openMin === null || closeMin === null) return false;
  return closeMin < openMin;
}

export function validateBusinessHours(hours: BusinessHourDraft[]): string[] {
  const errors: string[] = [];
  for (const h of hours) {
    const dayLabel = DAY_NAMES_PT[h.day_of_week] ?? `Dia ${h.day_of_week}`;
    if (h.is_closed) continue;
    const openMin = toMinutes(h.opens_at);
    const closeMin = toMinutes(h.closes_at);
    if (openMin === null || closeMin === null) {
      errors.push(`${dayLabel}: informe horários válidos no formato HH:MM.`);
      continue;
    }
    if (openMin === closeMin) {
      errors.push(
        `${dayLabel}: horário de abertura e fechamento não podem ser iguais.`,
      );
    }
  }
  return errors;
}

export function isStoreOpenAt(
  hours: BusinessHourDraft[],
  date: Date,
  timeZone = 'America/Sao_Paulo',
): boolean {
  if (hours.length === 0) return true;

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const today = weekdayMap[wd] ?? 0;
  const yesterday = (today + 6) % 7;
  const nowMin = hour * 60 + minute;

  const todayRow = hours.find((h) => h.day_of_week === today);
  if (todayRow && !todayRow.is_closed) {
    const openMin = toMinutes(todayRow.opens_at);
    const closeMin = toMinutes(todayRow.closes_at);
    if (openMin !== null && closeMin !== null) {
      if (openMin < closeMin && nowMin >= openMin && nowMin <= closeMin) {
        return true;
      }
      if (openMin > closeMin && nowMin >= openMin) {
        return true;
      }
    }
  }

  const yesterdayRow = hours.find((h) => h.day_of_week === yesterday);
  if (yesterdayRow && !yesterdayRow.is_closed) {
    const openMin = toMinutes(yesterdayRow.opens_at);
    const closeMin = toMinutes(yesterdayRow.closes_at);
    if (openMin !== null && closeMin !== null && openMin > closeMin) {
      if (nowMin <= closeMin) {
        return true;
      }
    }
  }

  return false;
}

export function formatBusinessHoursSummary(hours: BusinessHourDraft[]): string {
  const openDays = hours.filter((h) => !h.is_closed);
  if (openDays.length === 0) return 'Fechado';
  const first = openDays[0]!;
  return `${normalizeTimeHHMM(first.opens_at)} às ${normalizeTimeHHMM(first.closes_at)}`;
}
