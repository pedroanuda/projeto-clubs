import {
  IPackageModelItem,
  PackageCycleType,
  PackageFrequency,
} from '@/common/interfaces/IPackageModel';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return brlFormatter.format(safe);
}

export function formatDecimalInput(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseBRL(input: string): number {
  if (!input) return NaN;
  const cleaned = input
    .replace(/R\$/g, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
    .trim();

  if (!cleaned) return NaN;
  return Number.parseFloat(cleaned);
}

/**
 * Estima o valor avulso de um conjunto de itens de pacote.
 * Para pacotes mensais, frequência semanal é multiplicada por 4 semanas/mês.
 * Para pacotes regulares (por vindas), usa a quantidade exata do ciclo.
 */
export function estimateStandalonePrice(
  items: IPackageModelItem[],
  cycleType: PackageCycleType = 'monthly'
): number {
  return items.reduce((total, item) => {
    const unitPrice = item.base_price ?? 0;
    const multiplier = cycleType === 'monthly' && item.frequency === 'weekly' ? 4 : 1;
    return total + unitPrice * item.amount * multiplier;
  }, 0);
}

/** Alias mantido para compatibilidade */
export function estimateMonthlyStandalone(items: IPackageModelItem[]): number {
  return estimateStandalonePrice(items, 'monthly');
}

export function formatCycleUnit(cycleType?: PackageCycleType | string | null): string {
  return cycleType === 'visits' ? 'ciclo' : 'mês';
}

export function formatCycleTypeLabel(cycleType?: PackageCycleType | string | null): string {
  return cycleType === 'visits' ? 'Regular (por vindas)' : 'Mensal';
}

export function formatFrequencyUnit(frequency: PackageFrequency | string): string {
  if (frequency === 'weekly') return 'sem';
  if (frequency === 'cycle') return 'ciclo';
  return 'mês';
}

export function formatFrequencyLabel(frequency: PackageFrequency | string): string {
  if (frequency === 'weekly') return 'Semanal';
  if (frequency === 'cycle') return 'Por ciclo';
  return 'Mensal';
}
