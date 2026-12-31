import React from 'react';
import { Icon, IconButton } from 'actify';
import { SchedulingStatus } from '@/common/interfaces/IScheduling';
import { parseIsoDate, toIsoDate, todayIso, WEEKDAY_OPTIONS } from '@/utils/date';

interface MiniCalendarProps {
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  /** Mapa de 'YYYY-MM-DD' -> status do agendamento já existente para o pet */
  occupiedDates?: Record<string, SchedulingStatus>;
  /** Data original (ex.: ao remarcar), permitida mesmo estando no mapa */
  currentDate?: string;
  maxDate?: string;
  showTodayButton?: boolean;
  borderless?: boolean;
}

export default function MiniCalendar({
  selectedDate,
  onSelectDate,
  occupiedDates = {},
  currentDate,
  maxDate,
  showTodayButton = false,
  borderless = false,
}: MiniCalendarProps) {
  const initialDate = parseIsoDate(selectedDate) ?? new Date();
  const [viewYear, setViewYear] = React.useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = React.useState(initialDate.getMonth());
  const [pickingYear, setPickingYear] = React.useState(false);
  const today = todayIso();

  React.useEffect(() => {
    const parsed = parseIsoDate(selectedDate);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  }, [selectedDate]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });

  const firstDay = new Date(viewYear, viewMonth, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: (string | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(toIsoDate(new Date(viewYear, viewMonth, d, 12, 0, 0)));
  }

  const currentYear = new Date().getFullYear();
  const maxYear = maxDate ? Number(maxDate.slice(0, 4)) : currentYear + 5;
  const minYear = currentYear - 25;
  const years = React.useMemo(() => {
    const list: number[] = [];
    for (let y = maxYear; y >= minYear; y--) list.push(y);
    return list;
  }, [maxYear, minYear]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const hasOccupiedLegend = Object.keys(occupiedDates).length > 0;

  return (
    <div
      className={`p-3 rounded-2xl flex flex-col gap-2 ${borderless ? '' : 'border'}`}
      style={{
        backgroundColor: borderless
          ? 'transparent'
          : 'var(--md-sys-color-surface-container-lowest)',
        borderColor: 'var(--md-sys-color-outline-variant)',
        minWidth: '280px',
      }}
    >
      {/* Cabeçalho MD3: seletor de ano + setas de mês */}
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => setPickingYear((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-sm font-semibold capitalize cursor-pointer transition-colors hover:opacity-80"
          style={{
            backgroundColor: pickingYear
              ? 'var(--md-sys-color-surface-container)'
              : 'transparent',
            color: 'var(--md-sys-color-on-surface)',
          }}
        >
          <span>{monthLabel}</span>
          <Icon className="[--md-icon-size:18px]">
            {pickingYear ? 'Arrow_Drop_Up' : 'Arrow_Drop_Down'}
          </Icon>
        </button>

        {!pickingYear && (
          <div className="flex items-center">
            <IconButton aria-label="Mês anterior" onPress={prevMonth}>
              <Icon className="[--md-icon-size:20px]">Chevron_Left</Icon>
            </IconButton>
            <IconButton aria-label="Próximo mês" onPress={nextMonth}>
              <Icon className="[--md-icon-size:20px]">Chevron_Right</Icon>
            </IconButton>
          </div>
        )}
      </div>

      {pickingYear ? (
        <div className="grid grid-cols-3 gap-1.5 max-h-56 overflow-y-auto py-1 pr-1">
          {years.map((y) => {
            const isSelectedYear = y === viewYear;
            return (
              <button
                key={y}
                type="button"
                onClick={() => {
                  setViewYear(y);
                  setPickingYear(false);
                }}
                className="py-2 rounded-full text-sm font-medium cursor-pointer transition-colors hover:opacity-85"
                style={{
                  backgroundColor: isSelectedYear
                    ? 'var(--md-sys-color-primary)'
                    : 'transparent',
                  color: isSelectedYear
                    ? 'var(--md-sys-color-on-primary)'
                    : 'var(--md-sys-color-on-surface)',
                }}
              >
                {y}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_OPTIONS.map((w) => (
            <span
              key={w.value}
              className="text-[11px] font-medium py-1"
              style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
            >
              {w.letter}
            </span>
          ))}

          {cells.map((iso, idx) => {
            if (!iso) return <span key={`empty-${idx}`} />;

            const dayNum = Number(iso.slice(8, 10));
            const occupiedStatus = occupiedDates[iso];
            const isCurrent = iso === currentDate;
            const isOccupiedBlocked =
              Boolean(occupiedStatus) && occupiedStatus !== 'cancelled' && !isCurrent;
            const isAfterMax = Boolean(maxDate && iso > maxDate);
            const isDisabled = isOccupiedBlocked || isAfterMax;
            const isSelected = iso === selectedDate;
            const isToday = iso === today;

            let bg = 'transparent';
            let fg = 'var(--md-sys-color-on-surface)';
            let border = isToday
              ? '1px solid var(--md-sys-color-primary)'
              : '1px solid transparent';

            if (isSelected) {
              bg = 'var(--md-sys-color-primary)';
              fg = 'var(--md-sys-color-on-primary)';
            } else if (isOccupiedBlocked) {
              bg = 'var(--md-sys-color-error-container)';
              fg = 'var(--md-sys-color-on-error-container)';
            } else if (isCurrent) {
              bg = 'var(--md-sys-color-primary-container)';
              fg = 'var(--md-sys-color-on-primary-container)';
            }

            return (
              <button
                key={iso}
                type="button"
                disabled={isDisabled}
                title={
                  isOccupiedBlocked
                    ? 'Pet já possui agendamento neste dia'
                    : isCurrent
                      ? 'Dia atual do agendamento'
                      : iso
                }
                onClick={() => onSelectDate(iso)}
                className={`h-9 w-9 mx-auto rounded-full text-xs font-medium flex items-center justify-center transition-opacity ${
                  isOccupiedBlocked
                    ? 'opacity-65 cursor-not-allowed line-through'
                    : isAfterMax
                      ? 'opacity-30 cursor-not-allowed'
                      : 'cursor-pointer hover:opacity-80'
                }`}
                style={{ backgroundColor: bg, color: fg, border }}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      )}

      {(hasOccupiedLegend || currentDate || showTodayButton) && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-outline pt-1 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            {hasOccupiedLegend && (
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: 'var(--md-sys-color-error-container)' }}
                />
                Dia ocupado
              </span>
            )}
            {currentDate && (
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block"
                  style={{ backgroundColor: 'var(--md-sys-color-primary-container)' }}
                />
                Data atual
              </span>
            )}
          </div>
          {showTodayButton && (!maxDate || today <= maxDate) && (
            <button
              type="button"
              onClick={() => {
                onSelectDate(today);
                setPickingYear(false);
              }}
              className="text-xs font-semibold cursor-pointer hover:underline ml-auto"
              style={{ color: 'var(--md-sys-color-primary)' }}
            >
              Hoje
            </button>
          )}
        </div>
      )}
    </div>
  );
}
