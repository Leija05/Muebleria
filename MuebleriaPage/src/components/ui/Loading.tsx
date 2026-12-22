import { cn } from '@lib/utils/cn';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  color?: 'primary' | 'white';
}

const sizeClasses = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
};

export function Spinner({ size = 'md', className, color = 'primary' }: SpinnerProps) {
  return (
    <svg
      className={cn(
        'animate-spin',
        sizeClasses[size],
        color === 'primary' ? 'text-primary-700' : 'text-white',
        className
      )}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'circular' | 'rectangular';
  width?: string;
  height?: string;
}

export function Skeleton({ className, variant = 'text', width, height }: SkeletonProps) {
  const baseStyles = 'animate-pulse bg-neutral-200 dark:bg-neutral-700 rounded';

  switch (variant) {
    case 'circular':
      return <div className={cn(baseStyles, 'rounded-full', width ?? 'h-10 w-10', className)} />;
    case 'rectangular':
      return <div className={cn(baseStyles, width ?? 'w-full', height ?? 'h-12', className)} />;
    case 'text':
    default:
      return <div className={cn(baseStyles, 'h-4', width ?? 'w-3/4', className)} />;
  }
}

interface SkeletonTextProps {
  lines?: number;
  className?: string;
}

export function SkeletonText({ lines = 3, className }: SkeletonTextProps) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} variant="text" width={i === lines - 1 ? 'w-1/2' : 'w-full'} />
      ))}
    </div>
  );
}

interface SkeletonCardProps {
  className?: string;
}

export function SkeletonCard({ className }: SkeletonCardProps) {
  return (
    <div className={cn('bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-700 p-4 space-y-3', className)}>
      <div className="flex items-center gap-4">
        <Skeleton variant="circular" width="h-12 w-12" />
        <div className="flex-1 space-y-2">
          <Skeleton variant="text" width="w-1/3" />
          <Skeleton variant="text" width="w-1/4" />
        </div>
      </div>
      <Skeleton variant="text" width="w-full" />
      <Skeleton variant="text" width="w-2/3" />
    </div>
  );
}

interface SkeletonTableProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function SkeletonTable({ rows = 5, columns = 4, className }: SkeletonTableProps) {
  return (
    <div className={cn('overflow-x-auto rounded-lg border border-neutral-200 dark:border-neutral-700', className)}>
      <table className="w-full">
        <thead>
          <tr>
            {Array.from({ length: columns }).map((_, i) => (
              <th key={i} className="px-4 py-3 text-left">
                <Skeleton variant="text" width="w-3/4" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, rowIndex) => (
            <tr key={rowIndex}>
              {Array.from({ length: columns }).map((_, colIndex) => (
                <td key={colIndex} className="px-4 py-3">
                  <Skeleton variant="text" width="w-3/4" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface OverlayLoaderProps {
  isLoading: boolean;
  children: React.ReactNode;
  message?: string;
}

export function OverlayLoader({ isLoading, children, message }: OverlayLoaderProps) {
  return (
    <div className="relative">
      {children}
      {isLoading && (
        <div className="absolute inset-0 bg-white/80 dark:bg-neutral-950/80 flex items-center justify-center z-10 rounded-xl">
          <div className="flex flex-col items-center gap-3 p-6 bg-white dark:bg-neutral-900 rounded-lg shadow-lg border border-neutral-200 dark:border-neutral-700">
            <Spinner size="lg" />
            {message && <p className="text-sm text-neutral-600 dark:text-neutral-400">{message}</p>}
          </div>
        </div>
      )}
    </div>
  );
}