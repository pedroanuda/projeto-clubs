import { Icon } from 'actify';
import IScheduling from '@/common/interfaces/IScheduling';
import { formatBRL } from '@/utils/currency';
import { isSchedulingOverdue } from '@/utils/scheduling';
import { todayIso } from '@/utils/date';

interface PaymentChipProps {
  scheduling: IScheduling;
  today?: string;
  onClick?: () => void;
  /** Em listas compactas, exibe apenas quando há cobrança/pendência ou de forma textual discreta */
  minimal?: boolean;
}

export default function PaymentChip({
  scheduling,
  today = todayIso(),
  onClick,
  minimal = false,
}: PaymentChipProps) {
  if (scheduling.status === 'cancelled') return null;

  const overdue = isSchedulingOverdue(scheduling, today);

  let label = 'Sem cobrança';
  let icon = 'check_circle_outline';
  let isPill = false;
  let bg = 'var(--md-sys-color-surface-container)';
  let fg = 'var(--md-sys-color-on-surface-variant)';

  if (scheduling.payment_status === 'paid') {
    label = scheduling.payment
      ? `Pago · ${formatBRL(scheduling.payment.value)}`
      : 'Pago';
    icon = 'check_circle';
    isPill = !minimal;
    bg = 'var(--md-sys-color-surface-container)';
    fg = 'var(--md-sys-color-primary)';
  } else if (scheduling.payment_status === 'pending') {
    isPill = true;
    if (overdue) {
      label = `Em atraso · ${formatBRL(scheduling.total_charged)}`;
      icon = 'warning';
      bg = 'var(--md-sys-color-error-container)';
      fg = 'var(--md-sys-color-on-error-container)';
    } else {
      label = `Em aberto · ${formatBRL(scheduling.total_charged)}`;
      icon = 'payments';
      bg = 'var(--md-sys-color-tertiary-container)';
      fg = 'var(--md-sys-color-on-tertiary-container)';
    }
  } else if (scheduling.package_id) {
    if (scheduling.package_payment_status === 'pending') {
      label = 'Pacote pendente';
      icon = 'payments';
      isPill = true;
      bg = 'var(--md-sys-color-surface-variant)';
      fg = 'var(--md-sys-color-on-surface-variant)';
    } else {
      if (minimal) return null;
      label = 'Incluso no pacote';
      icon = 'inventory_2';
      isPill = false;
      fg = 'var(--md-sys-color-on-surface-variant)';
    }
  } else if (minimal) {
    return null;
  }

  const Tag = onClick ? 'button' : 'span';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={(e) => {
        if (!onClick) return;
        e.stopPropagation();
        onClick();
      }}
      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
        isPill ? 'px-2 py-0.5 rounded-full font-semibold' : ''
      } ${onClick ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''}`}
      style={{ backgroundColor: isPill ? bg : 'transparent', color: fg }}
    >
      <Icon className="[--md-icon-size:13px]">{icon}</Icon>
      <span>{label}</span>
    </Tag>
  );
}
