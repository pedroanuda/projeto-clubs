import React from 'react';
import Popover from '@mui/material/Popover';
import { Icon, IconButton, TextField } from 'actify';
import MiniCalendar from '@/components/Agenda/MiniCalendar';
import { formatFullBrDate, parseIsoDate, toIsoDate, todayIso } from '@/utils/date';

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  variant?: 'outlined' | 'filled';
  placeholder?: string;
  clearable?: boolean;
  maxDate?: string;
  helperText?: string;
  isRequired?: boolean;
  disabled?: boolean;
}

function formatMaskedBrInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function parseBrToIso(masked: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(masked.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const d = new Date(year, month - 1, day, 12, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return toIsoDate(d);
}

export default function DateField({
  label,
  value,
  onChange,
  variant = 'outlined',
  placeholder = 'dd/mm/aaaa',
  clearable = false,
  maxDate,
  helperText,
  isRequired = false,
  disabled = false,
}: DateFieldProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState(() => (value ? formatFullBrDate(value) : ''));

  React.useEffect(() => {
    setText(value ? formatFullBrDate(value) : '');
  }, [value]);

  const handleTextChange = (nextRaw: string) => {
    const masked = formatMaskedBrInput(nextRaw);
    setText(masked);

    if (!masked) {
      if (clearable || !isRequired) onChange('');
      return;
    }

    if (masked.length === 10) {
      const iso = parseBrToIso(masked);
      if (iso && (!maxDate || iso <= maxDate)) {
        onChange(iso);
      }
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      if (value && (clearable || !isRequired)) onChange('');
      return;
    }
    const iso = parseBrToIso(text);
    if (iso && (!maxDate || iso <= maxDate)) {
      onChange(iso);
      setText(formatFullBrDate(iso));
    } else {
      // Restaura último valor válido se o usuário deixou incompleto/inválido
      setText(value ? formatFullBrDate(value) : '');
    }
  };

  const isInvalid =
    text.length === 10 &&
    (!parseBrToIso(text) || Boolean(maxDate && (parseBrToIso(text) ?? '') > maxDate));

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
        errorMessage={
          isInvalid
            ? maxDate && (parseBrToIso(text) ?? '') > maxDate
              ? `A data não pode ser posterior a ${formatFullBrDate(maxDate)}.`
              : 'Data inválida.'
            : undefined
        }
        trailingIcon={
          <div className="flex items-center -mr-1">
            {clearable && value && !disabled && (
              <IconButton
                aria-label="Limpar data"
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
              aria-label={`Abrir calendário de ${label}`}
              isDisabled={disabled}
              onPress={() => setOpen(true)}
              style={{ width: '36px', height: '36px' }}
            >
              <Icon className="[--md-icon-size:20px]">Calendar_Month</Icon>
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
        <MiniCalendar
          selectedDate={parseIsoDate(value) ? value : maxDate && todayIso() > maxDate ? maxDate : todayIso()}
          onSelectDate={(iso) => {
            onChange(iso);
            setText(formatFullBrDate(iso));
            setOpen(false);
          }}
          maxDate={maxDate}
          showTodayButton
          borderless
        />
      </Popover>
    </div>
  );
}
