import { cn } from '@lib/utils/cn';
import type { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hover?: boolean;
  bordered?: boolean;
}

const paddingClasses = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

export function Card({ children, className, padding = 'md', hover = false, bordered = true }: CardProps) {
  return (
    <div
      className={cn(
        'bg-white dark:bg-neutral-900 rounded-2xl',
        bordered && 'border border-neutral-200 dark:border-neutral-700',
        'shadow-[0_1px_2px_rgba(39,28,21,0.04),0_8px_24px_rgba(39,28,21,0.035)]',
        hover && 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg cursor-pointer active:translate-y-0',
        paddingClasses[padding],
        className
      )}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function CardHeader({ title, description, action, className }: CardHeaderProps) {
  return (
    <div className={cn('flex items-start justify-between gap-4 mb-5', className)}>
      <div>
        <h3 className="text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">{title}</h3>
        {description && <p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-neutral-500 dark:text-neutral-400">{description}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}

interface CardContentProps {
  children: ReactNode;
  className?: string;
}

export function CardContent({ children, className }: CardContentProps) {
  return <div className={cn(className)}>{children}</div>;
}

interface CardFooterProps {
  children: ReactNode;
  className?: string;
}

export function CardFooter({ children, className }: CardFooterProps) {
  return (
    <div className={cn('mt-4 pt-4 border-t border-neutral-200 dark:border-neutral-700 flex items-center gap-2', className)}>
      {children}
    </div>
  );
}
