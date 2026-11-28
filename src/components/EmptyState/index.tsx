import { Button, Icon } from 'actify';
import clsx from 'clsx';

export interface EmptyStateAction {
  label: string;
  onPress: () => void;
  icon?: string;
}

export interface EmptyStateProps {
  icon: string;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  compact?: boolean;
  className?: string;
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={clsx(
        'flex flex-col items-center justify-center text-center select-none text-on-surface',
        compact ? 'py-5 px-4 gap-2 w-full' : 'grow p-8 gap-3',
        className
      )}
    >
      <div
        className={clsx(
          'rounded-full flex items-center justify-center bg-surface-container text-on-surface-variant',
          compact ? 'w-12 h-12' : 'w-20 h-20'
        )}
      >
        <Icon
          style={
            {
              '--md-icon-size': compact ? '1.5rem' : '2.5rem',
            } as React.CSSProperties
          }
        >
          {icon}
        </Icon>
      </div>

      <div className="flex flex-col gap-1 max-w-md">
        <h3 className={clsx('font-semibold', compact ? 'text-base' : 'text-xl')}>{title}</h3>
        {description && (
          <p className={clsx('text-outline', compact ? 'text-xs' : 'text-sm')}>{description}</p>
        )}
      </div>

      {(action || secondaryAction) && (
        <div className={clsx('flex flex-wrap items-center justify-center gap-2', compact ? 'mt-1' : 'mt-2')}>
          {action && (
            <Button variant="tonal" onPress={action.onPress}>
              {action.icon && (
                <Icon className="[--md-icon-size:1.15rem]">{action.icon}</Icon>
              )}
              <span>{action.label}</span>
            </Button>
          )}
          {secondaryAction && (
            <Button variant="text" onPress={secondaryAction.onPress}>
              {secondaryAction.icon && (
                <Icon className="[--md-icon-size:1.15rem]">{secondaryAction.icon}</Icon>
              )}
              <span>{secondaryAction.label}</span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
