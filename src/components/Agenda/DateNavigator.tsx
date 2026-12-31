import React from 'react';
import Popover from '@mui/material/Popover';
import { Button, Icon, IconButton } from 'actify';
import { IDaySummary } from '@/common/interfaces/IScheduling';
import MiniCalendar from './MiniCalendar';
import {
  addDays,
  formatDayLabel,
  startOfWeekIso,
  todayIso,
  WEEKDAY_OPTIONS,
} from '@/utils/date';

interface DateNavigatorProps {
  selectedDate: string;
  onChangeDate: (isoDate: string) => void;
  weekSummary: IDaySummary[];
}

const WEEK_STRIP_STORAGE_KEY = 'agenda.weekStripExpanded';

function readInitialWeekExpanded(): boolean {
  try {
    return window.localStorage.getItem(WEEK_STRIP_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function DateNavigator({
  selectedDate,
  onChangeDate,
  weekSummary,
}: DateNavigatorProps) {
  const today = todayIso();
  const weekStart = startOfWeekIso(selectedDate);
  const [calendarAnchor, setCalendarAnchor] = React.useState<HTMLElement | null>(null);
  const [weekExpanded, setWeekExpanded] = React.useState<boolean>(readInitialWeekExpanded);

  const toggleWeekStrip = () => {
    setWeekExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(WEEK_STRIP_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const summaryMap = React.useMemo(() => {
    const map = new Map<string, IDaySummary>();
    for (const s of weekSummary) {
      map.set(s.date, s);
    }
    return map;
  }, [weekSummary]);

  const weekDays = React.useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const iso = addDays(weekStart, i);
        return {
          iso,
          dayNum: Number(iso.slice(8, 10)),
          short: WEEKDAY_OPTIONS[i].short,
          summary: summaryMap.get(iso),
        };
      }),
    [weekStart, summaryMap]
  );

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1">
          <IconButton
            aria-label="Dia anterior"
            onPress={() => onChangeDate(addDays(selectedDate, -1))}
          >
            <Icon>Chevron_Left</Icon>
          </IconButton>

          <button
            type="button"
            onClick={(e) => setCalendarAnchor(e.currentTarget)}
            className="inline-flex items-center gap-1.5 text-base font-bold px-2.5 py-1.5 rounded-xl cursor-pointer transition-colors capitalize hover:opacity-85"
            style={{
              backgroundColor: calendarAnchor
                ? 'var(--md-sys-color-surface-container-high)'
                : 'transparent',
            }}
          >
            <span>{formatDayLabel(selectedDate, today)}</span>
            <Icon className="[--md-icon-size:18px] opacity-70">Calendar_Month</Icon>
          </button>

          <IconButton
            aria-label="Próximo dia"
            onPress={() => onChangeDate(addDays(selectedDate, 1))}
          >
            <Icon>Chevron_Right</Icon>
          </IconButton>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedDate !== today && (
            <Button variant="tonal" onPress={() => onChangeDate(today)}>
              Hoje
            </Button>
          )}
          <button
            type="button"
            onClick={toggleWeekStrip}
            aria-expanded={weekExpanded}
            aria-label={weekExpanded ? 'Recolher faixa da semana' : 'Mostrar faixa da semana'}
            title={weekExpanded ? 'Recolher semana' : 'Mostrar semana'}
            className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-full border cursor-pointer transition-colors hover:opacity-85"
            style={{
              backgroundColor: weekExpanded
                ? 'var(--md-sys-color-secondary-container)'
                : 'var(--md-sys-color-surface-container-lowest)',
              color: weekExpanded
                ? 'var(--md-sys-color-on-secondary-container)'
                : 'var(--md-sys-color-on-surface-variant)',
              borderColor: weekExpanded
                ? 'transparent'
                : 'var(--md-sys-color-outline-variant)',
            }}
          >
            <Icon className="[--md-icon-size:16px]">Date_Range</Icon>
            <span>Semana</span>
            <Icon className="[--md-icon-size:16px]">
              {weekExpanded ? 'Expand_Less' : 'Expand_More'}
            </Icon>
          </button>
        </div>
      </div>

      <Popover
        open={Boolean(calendarAnchor)}
        anchorEl={calendarAnchor}
        onClose={() => setCalendarAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.75,
              borderRadius: '16px',
              bgcolor: 'var(--md-sys-color-surface-container-lowest)',
              color: 'var(--md-sys-color-on-surface)',
              border: '1px solid var(--md-sys-color-outline-variant)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
            },
          },
        }}
      >
        <MiniCalendar
          selectedDate={selectedDate}
          onSelectDate={(iso) => {
            onChangeDate(iso);
            setCalendarAnchor(null);
          }}
          showTodayButton
          borderless
        />
      </Popover>

      {/* Faixa da semana (recolhível) */}
      {weekExpanded && (
        <div className="grid grid-cols-7 gap-1.5 mt-2.5">
          {weekDays.map((d) => {
            const isSelected = d.iso === selectedDate;
            const isToday = d.iso === today;
            const total = d.summary?.total ?? 0;

            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => onChangeDate(d.iso)}
                className="flex flex-col items-center py-1.5 px-1 rounded-xl border transition-colors cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--md-sys-color-primary-container)'
                    : 'var(--md-sys-color-surface-container-lowest)',
                  color: isSelected
                    ? 'var(--md-sys-color-on-primary-container)'
                    : 'var(--md-sys-color-on-surface)',
                  borderColor: isSelected
                    ? 'var(--md-sys-color-primary)'
                    : isToday
                      ? 'var(--md-sys-color-outline)'
                      : 'var(--md-sys-color-outline-variant)',
                }}
              >
                <span className="text-[11px] uppercase opacity-80">{d.short}</span>
                <span className="text-sm font-bold leading-tight">{d.dayNum}</span>
                <span
                  className="text-[10px] font-semibold mt-0.5 min-h-[14px]"
                  style={{
                    color:
                      total > 0
                        ? isSelected
                          ? 'var(--md-sys-color-on-primary-container)'
                          : 'var(--md-sys-color-primary)'
                        : 'var(--md-sys-color-on-surface-variant)',
                    opacity: total > 0 ? 1 : 0.45,
                  }}
                >
                  {total > 0 ? total : '–'}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
