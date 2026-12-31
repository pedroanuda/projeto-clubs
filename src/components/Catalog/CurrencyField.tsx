import { TextField } from 'actify';

interface CurrencyFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  variant?: 'outlined' | 'filled';
  suffixText?: string;
  placeholder?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  isInvalid?: boolean;
  errorMessage?: string;
  className?: string;
}

const MAX_DIGITS = 8; // Até R$ 999.999,99

function formatCentsFromDigits(digits: string): string {
  const trimmed = digits.replace(/^0+/, '');
  if (!trimmed) return '0,00';
  const cents = Number(trimmed);
  return (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Campo monetário em BRL usando TextField do Actify com prefixText "R$"
 * e preenchimento a partir dos centavos (ex.: 5 -> 0,05 -> 0,50 -> 5,00 -> 50,00).
 */
export default function CurrencyField({
  label,
  value,
  onChange,
  variant = 'outlined',
  suffixText,
  placeholder = '0,00',
  isRequired,
  isDisabled,
  isInvalid,
  errorMessage,
  className,
}: CurrencyFieldProps) {
  const handleChange = (next: string) => {
    if (!next || (value === '0,00' && next.length < value.length)) {
      onChange('');
      return;
    }

    const digits = next.replace(/\D/g, '').slice(0, MAX_DIGITS);
    if (!digits) {
      onChange('');
      return;
    }

    onChange(formatCentsFromDigits(digits));
  };

  return (
    <TextField
      label={label}
      variant={variant}
      prefixText="R$"
      suffixText={suffixText}
      placeholder={placeholder}
      value={value}
      onChange={handleChange}
      isRequired={isRequired}
      isDisabled={isDisabled}
      isInvalid={isInvalid}
      errorMessage={errorMessage}
      className={className}
    />
  );
}
