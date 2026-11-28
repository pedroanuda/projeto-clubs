import React from 'react';
import { Icon } from 'actify';
import clsx from 'clsx';

export interface PetPhotoPickerProps {
  value: string | null;
  name?: string;
  editable?: boolean;
  size?: 'sm' | 'md';
  onChange: (dataUrl: string | null) => void;
}

export default function PetPhotoPicker({
  value,
  name = '',
  editable = false,
  size = 'md',
  onChange,
}: PetPhotoPickerProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const sizeClasses = size === 'sm' ? 'w-24 h-24' : 'w-32 h-32';
  const initialSizeClasses = size === 'sm' ? 'text-3xl' : 'text-4xl';
  const displayInitial = name.trim() ? name.trim()[0].toUpperCase() : null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      onChange(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSelectClick = () => {
    if (!editable) return;
    fileInputRef.current?.click();
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onChange(null);
  };

  return (
    <div className="flex flex-col items-center gap-1.5 shrink-0">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />

      <div className="relative group">
        {value ? (
          <img
            src={value}
            alt={name || 'Foto do pet'}
            className={clsx(
              sizeClasses,
              'rounded-2xl object-cover border-2 border-outline-variant block'
            )}
          />
        ) : (
          <div
            className={clsx(
              sizeClasses,
              initialSizeClasses,
              'rounded-2xl bg-surface-variant text-on-surface-variant flex flex-col items-center justify-center font-bold border-2 border-outline-variant select-none',
              editable && 'border-dashed'
            )}
          >
            {displayInitial ? (
              <span>{displayInitial}</span>
            ) : (
              <Icon
                style={
                  {
                    '--md-icon-size': size === 'sm' ? '2rem' : '2.5rem',
                  } as React.CSSProperties
                }
              >
                Pets
              </Icon>
            )}
          </div>
        )}

        {editable && (
          <>
            <button
              type="button"
              onClick={handleSelectClick}
              className="absolute inset-0 bg-black/45 rounded-2xl flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition duration-200 cursor-pointer"
              title={value ? 'Alterar foto' : 'Adicionar foto'}
              aria-label={value ? 'Alterar foto' : 'Adicionar foto'}
            >
              <Icon className="[--md-icon-size:1.4rem]">Photo_Camera</Icon>
              <span className="text-[11px] font-medium mt-0.5">
                {value ? 'Alterar' : 'Adicionar'}
              </span>
            </button>

            {/* Subtle camera badge so editability is clear without hovering */}
            <button
              type="button"
              onClick={handleSelectClick}
              className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full flex items-center justify-center shadow-md cursor-pointer border border-outline-variant transition-transform hover:scale-105"
              style={{
                backgroundColor: 'var(--md-sys-color-primary-container)',
                color: 'var(--md-sys-color-on-primary-container)',
              }}
              title={value ? 'Alterar foto' : 'Adicionar foto'}
              aria-label={value ? 'Alterar foto' : 'Adicionar foto'}
            >
              <Icon className="[--md-icon-size:0.95rem]">Photo_Camera</Icon>
            </button>

            {value && (
              <button
                type="button"
                onClick={handleRemove}
                className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-105"
                style={{
                  backgroundColor: 'var(--md-sys-color-error-container)',
                  color: 'var(--md-sys-color-on-error-container)',
                }}
                title="Remover foto"
                aria-label="Remover foto"
              >
                <Icon className="[--md-icon-size:0.9rem]">Close</Icon>
              </button>
            )}
          </>
        )}
      </div>

      {editable && (
        <span className="text-[11px] text-outline select-none">
          {value ? 'Clique para trocar' : 'Foto (opcional)'}
        </span>
      )}
    </div>
  );
}
