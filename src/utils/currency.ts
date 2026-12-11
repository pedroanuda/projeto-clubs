import { IPackageModelItem } from '@/common/interfaces/IPackageModel';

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
 * Estima o valor mensal avulso de um conjunto de itens de pacote.
 * Frequência semanal é multiplicada por 4 semanas/mês.
 */
export function estimateMonthlyStandalone(items: IPackageModelItem[]): number {
  return items.reduce((total, item) => {
    const unitPrice = item.base_price ?? 0;
    const multiplier = item.frequency === 'weekly' ? 4 : 1;
    return total + unitPrice * item.amount * multiplier;
  }, 0);
}

export function formatFrequencyUnit(frequency: 'monthly' | 'weekly'): string {
  return frequency === 'weekly' ? 'sem' : 'mês';
}

export function formatFrequencyLabel(frequency: 'monthly' | 'weekly'): string {
  return frequency === 'weekly' ? 'Semanal' : 'Mensal';
}
