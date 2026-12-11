import React from 'react';
import { FocusRing, Icon, IconButton, Ripple, useFocusRing } from 'actify';
import IService from '@/common/interfaces/IService';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import { formatBRL } from '@/utils/currency';
import clsx from 'clsx';

interface ServiceCardProps {
  service: IService;
  selected?: boolean;
  onClick?: () => void;
  onEditClick?: () => void;
}

export default function ServiceCard({
  service,
  selected = false,
  onClick,
  onEditClick,
}: ServiceCardProps) {
  const { isFocusVisible, focusProps } = useFocusRing();
  const isArchived = service.status === 'archived';
  const id = React.useId();

  return (
    <div className="relative group">
      <div
        id={id}
        tabIndex={0}
        role="button"
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick?.();
          }
        }}
        {...focusProps}
        className={clsx(
          'relative cursor-pointer outline-0 px-3 py-2.5 transition-colors flex items-center gap-3 rounded-xl border',
          isArchived && 'opacity-70'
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
        <Ripple id={id} />
        <div
          className="w-11 h-11 rounded-full flex items-center justify-center shrink-0"
          style={{
            backgroundColor: 'var(--md-sys-color-secondary-container)',
            color: 'var(--md-sys-color-on-secondary-container)',
          }}
        >
          <Icon className="[--md-icon-size:22px]">{service.icon || DEFAULT_SERVICE_ICON}</Icon>
        </div>

        <div className="min-w-0 grow">
          <div className="flex items-center gap-2">
            <span className="font-medium text-base truncate">{service.name}</span>
            {isArchived && (
              <span
                className="text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0"
                style={{
                  backgroundColor: 'var(--md-sys-color-surface-variant)',
                  color: 'var(--md-sys-color-on-surface-variant)',
                }}
              >
                Arquivado
              </span>
            )}
          </div>
          <span
            className="text-sm font-medium"
            style={{ color: 'var(--md-sys-color-primary)' }}
          >
            {formatBRL(service.base_price)}
          </span>
        </div>
        {isFocusVisible && <FocusRing />}
      </div>

      {onEditClick && (
        <div
          className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0 absolute right-0 top-0 h-full flex items-center mr-2"
          onClick={(e) => e.stopPropagation()}
        >
          <IconButton aria-label={`Editar ${service.name}`} onPress={onEditClick}>
            <Icon>Edit</Icon>
          </IconButton>
        </div>
      )}
    </div>
  );
}
