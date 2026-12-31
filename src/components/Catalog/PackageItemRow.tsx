import { Icon, IconButton, SegmentedButton, SegmentedButtonSet } from 'actify';
import {
  IPackageModelItem,
  PackageCycleType,
  PackageFrequency,
} from '@/common/interfaces/IPackageModel';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { formatBRL, formatCycleUnit } from '@/utils/currency';

interface PackageItemRowProps {
  item: IPackageModelItem;
  cycleType?: PackageCycleType;
  onAmountChange: (amount: number) => void;
  onFrequencyChange: (frequency: PackageFrequency) => void;
  onRemove: () => void;
}

export default function PackageItemRow({
  item,
  cycleType = 'monthly',
  onAmountChange,
  onFrequencyChange,
  onRemove,
}: PackageItemRowProps) {
  const isArchived = item.service_status === 'archived';
  const unitPrice = item.base_price ?? 0;
  const subtotal =
    unitPrice * item.amount * (cycleType === 'monthly' && item.frequency === 'weekly' ? 4 : 1);
  const unitLabel = formatCycleUnit(cycleType);

  return (
    <div
      className="p-2.5 flex flex-col gap-2 rounded-xl border"
      style={{
        backgroundColor: 'var(--md-sys-color-surface-container-lowest)',
        borderColor: 'var(--md-sys-color-outline-variant)',
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--md-sys-color-secondary-container)',
              color: 'var(--md-sys-color-on-secondary-container)',
            }}
          >
            <Icon className="[--md-icon-size:20px]">{item.icon || DEFAULT_SERVICE_ICON}</Icon>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-medium text-sm truncate">
                {item.name ?? `Serviço #${item.service_id}`}
              </span>
              {isArchived && (
                <span
                  className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--md-sys-color-surface-variant)',
                    color: 'var(--md-sys-color-on-surface-variant)',
                  }}
                >
                  Arquivado
                </span>
              )}
            </div>
            <span
              className="text-xs"
              style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
            >
              {formatBRL(unitPrice)} un. · {formatBRL(subtotal)}/{unitLabel} avulso
            </span>
          </div>
        </div>

        <IconButton aria-label="Remover serviço" onPress={onRemove}>
          <Icon className="[--md-icon-size:20px]">Close</Icon>
        </IconButton>
      </div>

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div
          className="inline-flex items-center gap-1 rounded-full px-1 py-0.5 border"
          style={{
            backgroundColor: 'var(--md-sys-color-surface-container)',
            borderColor: 'var(--md-sys-color-outline-variant)',
          }}
        >
          <IconButton
            aria-label="Diminuir quantidade"
            isDisabled={item.amount <= 1}
            onPress={() => onAmountChange(Math.max(1, item.amount - 1))}
            style={{ width: '32px', height: '32px' }}
          >
            <Icon className="[--md-icon-size:18px]">Remove</Icon>
          </IconButton>
          <span className="w-8 text-center font-semibold text-sm select-none">
            {item.amount}×
          </span>
          <IconButton
            aria-label="Aumentar quantidade"
            onPress={() => onAmountChange(item.amount + 1)}
            style={{ width: '32px', height: '32px' }}
          >
            <Icon className="[--md-icon-size:18px]">Add</Icon>
          </IconButton>
        </div>

        {cycleType === 'visits' ? (
          <span
            className="text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: 'var(--md-sys-color-surface-container)',
              color: 'var(--md-sys-color-on-surface-variant)',
            }}
          >
            por ciclo
          </span>
        ) : (
          <SegmentedButtonSet>
            <div role="group" className="h-9 grid grid-flow-col auto-rows-auto">
              <SegmentedButton
                label="Semanal"
                selected={item.frequency === 'weekly'}
                onPress={() => onFrequencyChange('weekly')}
                className="rounded-l-full"
              />
              <SegmentedButton
                label="Mensal"
                selected={item.frequency === 'monthly'}
                onPress={() => onFrequencyChange('monthly')}
                className="rounded-r-full"
              />
            </div>
          </SegmentedButtonSet>
        )}
      </div>
    </div>
  );
}
