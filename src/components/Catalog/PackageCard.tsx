import React from 'react';
import { FocusRing, Icon, IconButton, Ripple, useFocusRing } from 'actify';
import IPackageModel from '@/common/interfaces/IPackageModel';
import { DEFAULT_SERVICE_ICON } from '@/common/serviceIcons';
import {
  estimateStandalonePrice,
  formatBRL,
  formatCycleUnit,
  formatFrequencyUnit,
} from '@/utils/currency';
import clsx from 'clsx';

interface PackageCardProps {
  pkg: IPackageModel;
  selected?: boolean;
  onClick?: () => void;
  onEditClick?: () => void;
}

export default function PackageCard({
  pkg,
  selected = false,
  onClick,
  onEditClick,
}: PackageCardProps) {
  const { isFocusVisible, focusProps } = useFocusRing();
  const isArchived = pkg.status === 'archived';
  const id = React.useId();

  const cycleType = pkg.cycle_type ?? 'monthly';
  const cycleUnit = formatCycleUnit(cycleType);
  const standalone = estimateStandalonePrice(pkg.services, cycleType);
  const savingsPercent =
    standalone > 0 && pkg.base_price < standalone
      ? Math.round(((standalone - pkg.base_price) / standalone) * 100)
      : 0;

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
          'relative cursor-pointer outline-0 px-3.5 py-3 rounded-xl border transition-colors flex flex-col gap-2.5',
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

        <div className="min-w-0 pr-10">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-base truncate">{pkg.name}</span>
            {isArchived && (
              <span
                className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--md-sys-color-surface-variant)',
                  color: 'var(--md-sys-color-on-surface-variant)',
                }}
              >
                Arquivado
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
            <span
              className="text-base font-bold"
              style={{ color: 'var(--md-sys-color-primary)' }}
            >
              {formatBRL(pkg.base_price)}
              <span className="text-xs font-normal opacity-80">/{cycleUnit}</span>
            </span>
            <span className="text-xs text-outline">
              {cycleType === 'visits'
                ? `${pkg.visits_quota ?? 1} vindas`
                : 'Mensal'}
            </span>
            {savingsPercent > 0 && (
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'var(--md-sys-color-tertiary-container)',
                  color: 'var(--md-sys-color-on-tertiary-container)',
                }}
              >
                -{savingsPercent}%
              </span>
            )}
          </div>
        </div>

        {pkg.services.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {pkg.services.map((item) => (
              <span
                key={item.service_id}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium"
                style={{
                  backgroundColor: selected
                    ? 'var(--md-sys-color-surface-container-lowest)'
                    : 'var(--md-sys-color-surface-container)',
                  color: 'var(--md-sys-color-on-surface-variant)',
                }}
              >
                <Icon className="[--md-icon-size:14px]">
                  {item.icon || DEFAULT_SERVICE_ICON}
                </Icon>
                <span>
                  {item.amount}× {item.name ?? `#${item.service_id}`}/
                  {formatFrequencyUnit(item.frequency)}
                </span>
              </span>
            ))}
          </div>
        )}

        {isFocusVisible && <FocusRing />}
      </div>

      {onEditClick && (
        <div
          className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0 absolute right-2 top-2"
          onClick={(e) => e.stopPropagation()}
        >
          <IconButton aria-label={`Editar ${pkg.name}`} onPress={onEditClick}>
            <Icon>Edit</Icon>
          </IconButton>
        </div>
      )}
    </div>
  );
}
