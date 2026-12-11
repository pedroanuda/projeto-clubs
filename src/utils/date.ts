export function parseSqliteDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw.replace(' ', 'T') + 'Z');
  return Number.isNaN(parsed.valueOf()) ? null : parsed;
}
