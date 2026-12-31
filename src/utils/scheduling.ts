import IScheduling, { SchedulingStatus } from '@/common/interfaces/IScheduling';
import { PaymentType } from '@/common/interfaces/IPayment';
import { todayIso } from './date';

export interface OwnerSchedulingGroup {
  key: string;
  ownerId: string | null;
  ownerName: string;
  items: IScheduling[];
}

export function groupSchedulingsByOwner(schedulings: IScheduling[]): OwnerSchedulingGroup[] {
  const map = new Map<string, OwnerSchedulingGroup>();

  for (const s of schedulings) {
    const key = s.owner_id ?? '__no_owner__';
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        ownerId: s.owner_id ?? null,
        ownerName: s.owner_name ?? 'Sem dono',
        items: [],
      };
      map.set(key, group);
    }
    group.items.push(s);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (!a.ownerId && b.ownerId) return 1;
    if (a.ownerId && !b.ownerId) return -1;
    return a.ownerName.localeCompare(b.ownerName, 'pt-BR');
  });
}

export function isSchedulingOverdue(
  scheduling: IScheduling,
  today: string = todayIso()
): boolean {
  return (
    scheduling.status !== 'cancelled' &&
    scheduling.payment_status === 'pending' &&
    scheduling.date < today
  );
}

export function getSchedulingStatusMeta(status: SchedulingStatus): {
  label: string;
  icon: string;
  bg: string;
  fg: string;
} {
  switch (status) {
    case 'fulfilled':
      return {
        label: 'Presente',
        icon: 'check_circle',
        bg: 'var(--md-sys-color-primary-container)',
        fg: 'var(--md-sys-color-on-primary-container)',
      };
    case 'lost':
      return {
        label: 'Perdido / gasto',
        icon: 'event_busy',
        bg: 'var(--md-sys-color-error-container)',
        fg: 'var(--md-sys-color-on-error-container)',
      };
    case 'cancelled':
      return {
        label: 'Cancelado',
        icon: 'cancel',
        bg: 'var(--md-sys-color-surface-container)',
        fg: 'var(--md-sys-color-on-surface-variant)',
      };
    default:
      return {
        label: 'Agendado',
        icon: 'schedule',
        bg: 'var(--md-sys-color-surface-container)',
        fg: 'var(--md-sys-color-on-surface-variant)',
      };
  }
}

export function getPaymentTypeLabel(type: PaymentType | string): string {
  switch (type) {
    case 'cash':
      return 'Dinheiro';
    case 'pix':
      return 'Pix';
    case 'credit':
      return 'Cartão de crédito';
    case 'debit':
      return 'Cartão de débito';
    default:
      return type;
  }
}

export const PAYMENT_TYPE_OPTIONS: { value: PaymentType; label: string; icon: string }[] = [
  { value: 'pix', label: 'Pix', icon: 'qr_code_2' },
  { value: 'cash', label: 'Dinheiro', icon: 'payments' },
  { value: 'debit', label: 'Débito', icon: 'credit_card' },
  { value: 'credit', label: 'Crédito', icon: 'credit_score' },
];
