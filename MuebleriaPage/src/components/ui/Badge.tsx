import { cn } from '@lib/utils/cn';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'neutral';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  dot?: boolean;
}

const variantClasses = {
  default: 'bg-primary-100 text-primary-800 dark:bg-primary-900/30 dark:text-primary-300',
  success: 'bg-success-bg text-success-dark dark:bg-success-bgDark dark:text-success-light',
  warning: 'bg-warning-bg text-warning-dark dark:bg-warning-bgDark dark:text-warning-light',
  error: 'bg-error-bg text-error-dark dark:bg-error-bgDark dark:text-error-light',
  info: 'bg-info-bg text-info-dark dark:bg-info-bgDark dark:text-info-light',
  neutral: 'bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
};

const sizeClasses = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-1 text-sm',
  lg: 'px-3 py-1.5 text-base',
};

export function Badge({ children, variant = 'default', size = 'md', className, dot }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium rounded-full',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
    >
      {dot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            variant === 'success' && 'bg-success-DEFAULT',
            variant === 'warning' && 'bg-warning-DEFAULT',
            variant === 'error' && 'bg-error-DEFAULT',
            variant === 'info' && 'bg-info-DEFAULT',
            variant === 'neutral' && 'bg-neutral-500',
            variant === 'default' && 'bg-primary-500'
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

interface StatusBadgeProps {
  status: string;
  statusMap?: Record<string, 'default' | 'success' | 'warning' | 'error' | 'info' | 'neutral'>;
  showDot?: boolean;
}

export function StatusBadge({ status, statusMap = {}, showDot = true }: StatusBadgeProps) {
  const variant = statusMap[status] ?? 'default';
  const label = status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' ');
  return <Badge variant={variant} dot={showDot}>{label}</Badge>;
}