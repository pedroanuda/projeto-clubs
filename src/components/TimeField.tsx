import React from 'react';
import Popover from '@mui/material/Popover';
import { Icon, IconButton, TextField } from 'actify';

interface TimeFieldProps {
  label: string;
  value: string;
  onChange: (time: string) => void;
  variant?: 'outlined' | 'filled';
  placeholder?: string;
  clearable?: boolean;
  helperText?: string;
  isRequired?: boolean;
  disabled?: boolean;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));

function formatMaskedTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function parseTime(masked: string): string | null {
  const match = /^(\d{2}):(\d{2})$/.exec(masked.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function parseHourOnly(raw: string): string | null {
  const match = /^(\d{1,2})$/.exec(raw.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  if (hours < 0 || hours > 23) return null;
  return `${String(hours).padStart(2, '0')}:00`;
}

export default function TimeField({
  label,
  value,
  onChange,
  variant = 'outlined',
  placeholder = 'hh:mm',
  clearable = false,
  helperText,
  isRequired = false,
  disabled = false,
}: TimeFieldProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const hoursColRef = React.useRef<HTMLDivElement>(null);
  const minutesColRef = React.useRef<HTMLDivElement>(null);

  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState(() => (value ? value.slice(0, 5) : ''));

  React.useEffect(() => {
    setText(value ? value.slice(0, 5) : '');
  }, [value]);

  const parsedCurrent = parseTime(value ? value.slice(0, 5) : '');
  const selectedHour = parsedCurrent ? parsedCurrent.slice(0, 2) : null;
  const selectedMinute = parsedCurrent ? parsedCurrent.slice(3, 5) : null;

  React.useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const targetHour = selectedHour ?? '08';
      const hourBtn = hoursColRef.current?.querySelector<HTMLButtonElement>(
        `[data-hour="${targetHour}"]`
      );
      hourBtn?.scrollIntoView({ block: 'center' });

      if (selectedMinute) {
        const minBtn = minutesColRef.current?.querySelector<HTMLButtonElement>(
          `[data-minute="${selectedMinute}"]`
        );
        minBtn?.scrollIntoView({ block: 'center' });
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [open, selectedHour, selectedMinute]);

  const handleTextChange = (nextRaw: string) => {
    const masked = formatMaskedTimeInput(nextRaw);
    setText(masked);

    if (!masked) {
      if (clearable || !isRequired) onChange('');
      return;
    }

    if (masked.length === 5) {
      const parsed = parseTime(masked);
      if (parsed) onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      if (value && (clearable || !isRequired)) onChange('');
      return;
    }
    const parsed = parseTime(text) ?? parseHourOnly(text);
    if (parsed) {
      onChange(parsed);
      setText(parsed);
    } else {
      setText(value ? value.slice(0, 5) : '');
    }
  };

  const handleSelectHour = (hh: string) => {
    const mm = selectedMinute ?? '00';
    const next = `${hh}:${mm}`;
    onChange(next);
    setText(next);
  };

  const handleSelectMinute = (mm: string) => {
    const hh = selectedHour ?? '08';
    const next = `${hh}:${mm}`;
    onChange(next);
    setText(next);
    if (selectedHour) setOpen(false);
  };

  const handleSelectNow = () => {
    const now = new Date();
    const next = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    onChange(next);
    setText(next);
    setOpen(false);
  };

  const isInvalid = text.length === 5 && !parseTime(text);

  return (
    <div ref={containerRef} className="flex flex-col gap-1 w-full">
      <TextField
        label={label}
        variant={variant}
        placeholder={placeholder}
        value={text}
        onChange={handleTextChange}
        onBlur={handleBlur}
        isRequired={isRequired}
        isDisabled={disabled}
        isInvalid={isInvalid}
        errorMessage={isInvalid ? 'Horário inválido.' : undefined}
        trailingIcon={
          <div className="flex items-center -mr-1">
            {clearable && value && !disabled && (
              <IconButton
                aria-label="Limpar horário"
                onPress={() => {
                  onChange('');
                  setText('');
                }}
                style={{ width: '32px', height: '32px' }}
              >
                <Icon className="[--md-icon-size:18px]">Close</Icon>
              </IconButton>
            )}
            <IconButton
              aria-label={`Abrir seletor de ${label}`}
              isDisabled={disabled}
              onPress={() => setOpen(true)}
              style={{ width: '36px', height: '36px' }}
            >
              <Icon className="[--md-icon-size:20px]">Schedule</Icon>
            </IconButton>
          </div>
        }
      />

      {helperText && !isInvalid && (
        <span className="text-[11px] text-outline px-1">{helperText}</span>
      )}

      <Popover
        open={open}
        anchorEl={containerRef.current}
        onClose={() => setOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.75,
              borderRadius: '20px',
              bgcolor: 'var(--md-sys-color-surface-container-high)',
              color: 'var(--md-sys-color-on-surface)',
              border: '1px solid var(--md-sys-color-outline-variant)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
            },
          },
        }}
      >
        <div className="p-3 flex flex-col gap-2.5" style={{ minWidth: '216px' }}>
          {/* Visor do horário selecionado */}
          <div className="flex items-center justify-between px-1">
            <span
              className="text-xs font-medium"
              style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
            >
              Horário
            </span>
            <span
              className="text-base font-bold tabular-nums tracking-wide"
              style={{ color: 'var(--md-sys-color-primary)' }}
            >
              {parsedCurrent ?? '--:--'}
            </span>
          </div>

          {/* Colunas de Hora e Minuto */}
          <div
            className="grid grid-cols-2 gap-2 border-y py-2"
            style={{ borderColor: 'var(--md-sys-color-outline-variant)' }}
          >
            <div className="flex flex-col gap-1">
              <span
                className="text-[11px] font-medium text-center"
                style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
              >
                Hora
              </span>
              <div
                ref={hoursColRef}
                className="flex flex-col gap-0.5 max-h-48 overflow-y-auto pr-0.5"
              >
                {HOURS.map((hh) => {
                  const active = hh === selectedHour;
                  return (
                    <button
                      key={hh}
                      type="button"
                      data-hour={hh}
                      onClick={() => handleSelectHour(hh)}
                      className="py-1.5 rounded-full text-sm font-medium tabular-nums cursor-pointer transition-colors hover:opacity-85"
                      style={{
                        backgroundColor: active
                          ? 'var(--md-sys-color-primary)'
                          : 'transparent',
                        color: active
                          ? 'var(--md-sys-color-on-primary)'
                          : 'var(--md-sys-color-on-surface)',
                      }}
                    >
                      {hh}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span
                className="text-[11px] font-medium text-center"
                style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
              >
                Min
              </span>
              <div
                ref={minutesColRef}
                className="flex flex-col gap-0.5 max-h-48 overflow-y-auto pr-0.5"
              >
                {MINUTES.map((mm) => {
                  const active = mm === selectedMinute;
                  return (
                    <button
                      key={mm}
                      type="button"
                      data-minute={mm}
                      onClick={() => handleSelectMinute(mm)}
                      className="py-1.5 rounded-full text-sm font-medium tabular-nums cursor-pointer transition-colors hover:opacity-85"
                      style={{
                        backgroundColor: active
                          ? 'var(--md-sys-color-primary)'
                          : 'transparent',
                        color: active
                          ? 'var(--md-sys-color-on-primary)'
                          : 'var(--md-sys-color-on-surface)',
                      }}
                    >
                      {mm}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Rodapé */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleSelectNow}
              className="px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-opacity hover:opacity-80"
              style={{ color: 'var(--md-sys-color-primary)' }}
            >
              Agora
            </button>
            <div className="flex items-center gap-1">
              {(clearable || !isRequired) && value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setText('');
                    setOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer transition-opacity hover:opacity-80"
                  style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
                >
                  Limpar
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: 'var(--md-sys-color-primary-container)',
                  color: 'var(--md-sys-color-on-primary-container)',
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      </Popover>
    </div>
  );
}
