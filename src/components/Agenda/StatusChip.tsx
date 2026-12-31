import { Icon } from 'actify';
import { SchedulingStatus } from '@/common/interfaces/IScheduling';
import { getSchedulingStatusMeta } from '@/utils/scheduling';

interface StatusChipProps {
  status: SchedulingStatus;
  compact?: boolean;
}

export default function StatusChip({ status, compact = false }: StatusChipProps) {
  const meta = getSchedulingStatusMeta(status);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold ${
        compact ? 'text-[11px] px-2 py-0.5' : 'text-xs px-2.5 py-1'
      }`}
      style={{ backgroundColor: meta.bg, color: meta.fg }}
    >
      <Icon className={compact ? '[--md-icon-size:13px]' : '[--md-icon-size:15px]'}>
        {meta.icon}
      </Icon>
      <span>{meta.label}</span>
    </span>
  );
}
