import type { LucideIcon } from 'lucide-react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@lib/utils/cn';
import { Card } from './Card';

export type KpiTone = 'primary' | 'success' | 'warning' | 'error' | 'info' | 'neutral';

interface KpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: KpiTone;
  trend?: 'up' | 'down' | 'neutral';
  loading?: boolean;
  onClick?: () => void;
  className?: string;
}

const toneStyles: Record<KpiTone, { iconWrap: string; icon: string; badge: string }> = {
  primary: {
    iconWrap: 'bg-primary-100 dark:bg-primary-900/30',
    icon: 'text-primary-700 dark:text-primary-300',
    badge: 'text-primary-700 dark:text-primary-300',
  },
  success: {
    iconWrap: 'bg-success-bg dark:bg-success-bgDark',
    icon: 'text-success-dark dark:text-success-light',
    badge: 'text-success-dark dark:text-success-light',
  },
  warning: {
    iconWrap: 'bg-warning-bg dark:bg-warning-bgDark',
    icon: 'text-warning-dark dark:text-warning-light',
    badge: 'text-warning-dark dark:text-warning-light',
  },
  error: {
    iconWrap: 'bg-error-bg dark:bg-error-bgDark',
    icon: 'text-error-dark dark:text-error-light',
    badge: 'text-error-dark dark:text-error-light',
  },
  info: {
    iconWrap: 'bg-info-bg dark:bg-info-bgDark',
    icon: 'text-info-dark dark:text-info-light',
    badge: 'text-info-dark dark:text-info-light',
  },
  neutral: {
    iconWrap: 'bg-neutral-100 dark:bg-neutral-800',
    icon: 'text-neutral-600 dark:text-neutral-300',
    badge: 'text-neutral-500 dark:text-neutral-400',
  },
};

export function KpiCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = 'primary',
  trend = 'neutral',
  loading = false,
  onClick,
  className,
}: KpiCardProps) {
  const styles = toneStyles[tone];

  return (
    <Card
      hover={Boolean(onClick)}
      className={cn(
        'relative overflow-hidden transition-all duration-200',
        onClick && 'hover:border-primary-300 dark:hover:border-primary-700',
        className
      )}
    >
      <div
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={
          onClick
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onClick();
                }
              }
            : undefined
        }
        className="flex flex-col justify-between h-full focus:outline-none"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400 truncate">
              {label}
            </p>
            {loading ? (
              <div className="mt-2 h-7 w-28 rounded bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
            ) : (
              <p className="mt-1.5 text-2xl font-bold tracking-tight text-neutral-900 dark:text-neutral-50 tabular-nums truncate">
                {value}
              </p>
            )}
          </div>
          <div className={cn('p-2.5 rounded-xl flex-shrink-0', styles.iconWrap)}>
            <Icon className={cn('h-5 w-5', styles.icon)} aria-hidden="true" />
          </div>
        </div>

        {subtitle && (
          <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-1.5">
            {trend === 'up' && <TrendingUp className={cn('h-3.5 w-3.5 flex-shrink-0', styles.badge)} aria-hidden="true" />}
            {trend === 'down' && <TrendingDown className={cn('h-3.5 w-3.5 flex-shrink-0', styles.badge)} aria-hidden="true" />}
            <span className={cn('text-xs font-medium truncate', styles.badge)}>{subtitle}</span>
          </div>
        )}
      </div>
    </Card>
  );
}
