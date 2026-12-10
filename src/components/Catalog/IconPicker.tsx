import React from 'react';
import { FocusRing, Icon, Ripple, useFocusRing } from 'actify';
import { SERVICE_ICONS, ServiceIconOption } from '@/common/serviceIcons';
import clsx from 'clsx';

interface IconOptionButtonProps {
  option: ServiceIconOption;
  selected: boolean;
  onSelect: (name: string) => void;
}

function IconOptionButton({ option, selected, onSelect }: IconOptionButtonProps) {
  const { isFocusVisible, focusProps } = useFocusRing();
  const id = React.useId();

  return (
    <button
      id={id}
      type="button"
      title={option.label}
      aria-label={option.label}
      aria-pressed={selected}
      onClick={() => onSelect(option.name)}
      {...focusProps}
      className={clsx(
        'relative flex flex-col items-center justify-center gap-1 rounded-xl p-2.5 cursor-pointer outline-0 transition-colors border',
        selected
          ? 'border-primary'
          : 'border-transparent hover:border-outline-variant'
      )}
      style={{
        backgroundColor: selected
          ? 'var(--md-sys-color-secondary-container)'
          : 'var(--md-sys-color-surface-container-low)',
        color: selected
          ? 'var(--md-sys-color-on-secondary-container)'
          : 'var(--md-sys-color-on-surface-variant)',
        borderColor: selected
          ? 'var(--md-sys-color-primary)'
          : 'var(--md-sys-color-outline-variant)',
      }}
    >
      <Ripple id={id} />
      <Icon fill={selected} className="[--md-icon-size:24px]">
        {option.name}
      </Icon>
      <span className="text-[11px] leading-tight truncate max-w-full font-medium">
        {option.label}
      </span>
      {isFocusVisible && <FocusRing />}
    </button>
  );
}

interface IconPickerProps {
  value: string;
  onChange: (iconName: string) => void;
}

export default function IconPicker({ value, onChange }: IconPickerProps) {
  return (
    <div>
      <span
        className="block text-sm font-medium mb-2"
        style={{ color: 'var(--md-sys-color-on-surface-variant)' }}
      >
        Ícone do serviço
      </span>
      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {SERVICE_ICONS.map((option) => (
          <IconOptionButton
            key={option.name}
            option={option}
            selected={value === option.name}
            onSelect={onChange}
          />
        ))}
      </div>
    </div>
  );
}
