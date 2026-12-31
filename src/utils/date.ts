export function parseSqliteDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw.replace(' ', 'T') + 'Z');
  return Number.isNaN(parsed.valueOf()) ? null : parsed;
}

/** Converte Date local para 'YYYY-MM-DD'. */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Converte 'YYYY-MM-DD' (ou timestamp) para Date local (meio-dia, evitando shifts de fuso/DST). */
export function parseIsoDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const datePart = raw.trim().split(/[ T]/)[0];
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const d = parseIsoDate(isoDate) ?? new Date();
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/** Segunda-feira da semana que contém `isoDate`. */
export function startOfWeekIso(isoDate: string): string {
  const d = parseIsoDate(isoDate) ?? new Date();
  const day = d.getDay(); // 0=dom, 1=seg...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toIsoDate(d);
}

/** Retorna 1 (segunda) a 7 (domingo) para um Date ou string ISO. */
export function isoWeekday(isoDate: string): number {
  const d = parseIsoDate(isoDate) ?? new Date();
  const day = d.getDay();
  return day === 0 ? 7 : day;
}

export function formatShortBrDate(isoDate?: string | null): string {
  const d = parseIsoDate(isoDate);
  if (!d) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

export function formatFullBrDate(isoDate?: string | null): string {
  const d = parseIsoDate(isoDate);
  if (!d) return '—';
  return d.toLocaleDateString('pt-BR');
}

export function formatDayLabel(isoDate: string, today: string = todayIso()): string {
  const d = parseIsoDate(isoDate);
  if (!d) return isoDate;

  const formatted = d.toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });

  if (isoDate === today) return `Hoje · ${formatted}`;
  if (isoDate === addDays(today, -1)) return `Ontem · ${formatted}`;
  if (isoDate === addDays(today, 1)) return `Amanhã · ${formatted}`;
  return formatted;
}

export const WEEKDAY_OPTIONS: { value: number; short: string; letter: string; label: string }[] = [
  { value: 1, short: 'seg', letter: 'S', label: 'Segunda' },
  { value: 2, short: 'ter', letter: 'T', label: 'Terça' },
  { value: 3, short: 'qua', letter: 'Q', label: 'Quarta' },
  { value: 4, short: 'qui', letter: 'Q', label: 'Quinta' },
  { value: 5, short: 'sex', letter: 'S', label: 'Sexta' },
  { value: 6, short: 'sáb', letter: 'S', label: 'Sábado' },
  { value: 7, short: 'dom', letter: 'D', label: 'Domingo' },
];

export function formatWeekdaysSummary(weekdays: number[]): string {
  return weekdays
    .slice()
    .sort((a, b) => a - b)
    .map((w) => WEEKDAY_OPTIONS.find((opt) => opt.value === w)?.short ?? '')
    .filter(Boolean)
    .join(', ');
}
