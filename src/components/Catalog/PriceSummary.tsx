import { Icon } from 'actify';
import { IPackageModelItem, PackageCycleType } from '@/common/interfaces/IPackageModel';
import { estimateStandalonePrice, formatBRL, formatCycleUnit } from '@/utils/currency';

interface PriceSummaryProps {
  items: IPackageModelItem[];
  packagePrice: number;
  cycleType?: PackageCycleType;
}

export default function PriceSummary({
  items,
  packagePrice,
  cycleType = 'monthly',
}: PriceSummaryProps) {
  const standalone = estimateStandalonePrice(items, cycleType);
  const unitLabel = formatCycleUnit(cycleType);
  const hasValidPrice = Number.isFinite(packagePrice) && packagePrice >= 0;

  let tone: 'savings' | 'neutral' | 'warning' = 'neutral';
  let badgeText = 'Mesmo valor do avulso';
  let badgeIcon = 'Balance';

  if (standalone > 0 && hasValidPrice) {
    const diff = standalone - packagePrice;
    const pct = Math.round((Math.abs(diff) / standalone) * 100);

    if (diff > 0.009) {
      tone = 'savings';
      badgeText = `Economia de ${pct}% (${formatBRL(diff)})`;
      badgeIcon = 'Savings';
    } else if (diff < -0.009) {
      tone = 'warning';
      badgeText = `${pct}% acima do avulso (+${formatBRL(Math.abs(diff))})`;
      badgeIcon = 'Warning';
    }
  }

  const badgeStyle: React.CSSProperties =
    tone === 'savings'
      ? {
          backgroundColor: 'var(--md-sys-color-primary-container)',
          color: 'var(--md-sys-color-on-primary-container)',
        }
      : tone === 'warning'
        ? {
            backgroundColor: 'var(--md-sys-color-error-container)',
            color: 'var(--md-sys-color-on-error-container)',
          }
        : {
            backgroundColor: 'var(--md-sys-color-surface-variant)',
            color: 'var(--md-sys-color-on-surface-variant)',
          };

  return (
    <div
      className="p-3.5 flex flex-col gap-2 rounded-xl"
      style={{
        backgroundColor: 'var(--md-sys-color-surface-container-high)',
      }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span
          className="text-xs font-medium"
          style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
        >
          Valor avulso estimado ({cycleType === 'visits' ? 'por ciclo' : 'mensal'})
        </span>
        <span className="text-sm font-semibold">
          {formatBRL(standalone)}/{unitLabel}
        </span>
      </div>

      {standalone > 0 && hasValidPrice && (
        <div
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg w-fit"
          style={badgeStyle}
        >
          <Icon className="[--md-icon-size:16px]">{badgeIcon}</Icon>
          <span>{badgeText}</span>
        </div>
      )}

      <span
        className="text-[11px]"
        style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
      >
        {cycleType === 'visits'
          ? 'Valor calculado com base na quantidade de cada serviço no ciclo.'
          : 'Serviços semanais são estimados como 4×/mês (podendo variar para 5 em meses mais longos).'}
      </span>
    </div>
  );
}
