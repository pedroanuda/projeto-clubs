import { Button, Icon } from 'actify';
import IScheduling from '@/common/interfaces/IScheduling';
import { OwnerSchedulingGroup } from '@/utils/scheduling';
import SchedulingRow from './SchedulingRow';

interface OwnerGroupProps {
  group: OwnerSchedulingGroup;
  selectedId?: string;
  onSelectScheduling: (id: number) => void;
  onTogglePresent: (scheduling: IScheduling) => void;
  onMarkAllPresent: (ids: number[]) => void;
  onOpenOwnerPayment: (group: OwnerSchedulingGroup) => void;
  onPaymentChipClick: (scheduling: IScheduling) => void;
}

export default function OwnerGroup({
  group,
  selectedId,
  onSelectScheduling,
  onTogglePresent,
  onMarkAllPresent,
  onOpenOwnerPayment,
  onPaymentChipClick,
}: OwnerGroupProps) {
  const waitingIds = group.items
    .filter((s) => s.status === 'todate')
    .map((s) => s.id);

  const hasAnyPendingPayment = group.items.some(
    (s) =>
      s.status !== 'cancelled' &&
      (s.payment_status === 'pending' || s.package_payment_status === 'pending')
  );

  return (
    <div
      className="flex flex-col gap-2 p-3 rounded-2xl"
      style={{ backgroundColor: 'var(--md-sys-color-surface-container)' }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap px-1">
        <div className="flex items-center gap-2 min-w-0">
          <Icon
            className="[--md-icon-size:18px] shrink-0"
            style={{ color: 'var(--md-sys-color-primary)' }}
          >
            Person
          </Icon>
          <span className="font-semibold text-sm truncate">{group.ownerName}</span>
          <span className="text-xs text-outline shrink-0">
            · {group.items.length} {group.items.length === 1 ? 'pet' : 'pets'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {hasAnyPendingPayment && (
            <Button
              variant="text"
              onPress={() => onOpenOwnerPayment(group)}
            >
              <Icon className="[--md-icon-size:16px]">Payments</Icon>
              <span>Pagar</span>
            </Button>
          )}
          {waitingIds.length >= 2 && (
            <Button
              variant="tonal"
              onPress={() => onMarkAllPresent(waitingIds)}
            >
              <Icon className="[--md-icon-size:16px]">Done_All</Icon>
              <span>Todos presentes ({waitingIds.length})</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {group.items.map((item) => (
          <SchedulingRow
            key={item.id}
            scheduling={item}
            selected={String(item.id) === selectedId}
            onSelect={() => onSelectScheduling(item.id)}
            onTogglePresent={() => onTogglePresent(item)}
            onPaymentClick={() => onPaymentChipClick(item)}
          />
        ))}
      </div>
    </div>
  );
}
