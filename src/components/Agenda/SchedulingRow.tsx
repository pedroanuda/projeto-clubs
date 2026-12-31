import { Icon, IconButton } from 'actify';
import IScheduling from '@/common/interfaces/IScheduling';
import { usePetPhotoSrc } from '@/common/hooks/usePetPhotoSrc';
import StatusChip from './StatusChip';
import PaymentChip from './PaymentChip';
import clsx from 'clsx';

interface SchedulingRowProps {
  scheduling: IScheduling;
  selected?: boolean;
  onSelect: () => void;
  onTogglePresent: () => void;
  onPaymentClick?: () => void;
}

export default function SchedulingRow({
  scheduling,
  selected = false,
  onSelect,
  onTogglePresent,
  onPaymentClick,
}: SchedulingRowProps) {
  const { src, handleError } = usePetPhotoSrc(scheduling.dog_picture_path);
  const isFulfilled = scheduling.status === 'fulfilled';
  const isInactive = scheduling.status === 'cancelled' || scheduling.status === 'lost';

  const servicesSummary = scheduling.services.map((s) => s.name).join(', ');
  const visitSummary =
    scheduling.visit_index && scheduling.visits_quota
      ? `Vinda ${scheduling.visit_index}/${scheduling.visits_quota}`
      : null;
  const secondaryLine = [servicesSummary, visitSummary].filter(Boolean).join(' · ');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={clsx(
        'flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border cursor-pointer transition-colors outline-0',
        isInactive && 'opacity-65'
      )}
      style={{
        backgroundColor: selected
          ? 'var(--md-sys-color-surface-container-high)'
          : 'var(--md-sys-color-surface-container-lowest)',
        borderColor: selected
          ? 'var(--md-sys-color-primary)'
          : 'var(--md-sys-color-outline-variant)',
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {src ? (
          <img
            src={src}
            alt={scheduling.dog_name}
            onError={handleError}
            className="w-9 h-9 rounded-full object-cover shrink-0"
          />
        ) : (
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 font-semibold text-sm"
            style={{
              backgroundColor: 'var(--md-sys-color-surface-variant)',
              color: 'var(--md-sys-color-on-surface-variant)',
            }}
          >
            {scheduling.dog_name[0]?.toUpperCase() ?? '?'}
          </div>
        )}

        <div className="min-w-0 flex flex-col">
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="font-semibold text-sm truncate">{scheduling.dog_name}</span>
            {scheduling.time && (
              <span className="text-xs font-medium text-primary shrink-0">
                {scheduling.time}
              </span>
            )}
            <span className="text-xs text-outline truncate hidden sm:inline">
              · {scheduling.breed_name}
            </span>
          </div>

          {secondaryLine && (
            <span className="text-xs text-outline truncate">{secondaryLine}</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
        {isInactive ? (
          <StatusChip status={scheduling.status} compact />
        ) : (
          <PaymentChip scheduling={scheduling} minimal onClick={onPaymentClick} />
        )}

        {!isInactive && (
          <IconButton
            aria-label={isFulfilled ? 'Desfazer presença' : 'Marcar presente'}
            onPress={onTogglePresent}
            style={{
              backgroundColor: isFulfilled
                ? 'var(--md-sys-color-primary)'
                : 'var(--md-sys-color-surface-container)',
              color: isFulfilled
                ? 'var(--md-sys-color-on-primary)'
                : 'var(--md-sys-color-on-surface-variant)',
            }}
          >
            <Icon className="[--md-icon-size:20px]">
              {isFulfilled ? 'check_circle' : 'radio_button_unchecked'}
            </Icon>
          </IconButton>
        )}
      </div>
    </div>
  );
}
