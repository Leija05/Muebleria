import type { ReactNode } from 'react';
import { cn } from '@lib/utils/cn';
import { Link } from 'react-router-dom';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  current?: boolean;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
  separator?: ReactNode;
}

export function Breadcrumb({ items, className, separator }: BreadcrumbProps) {
  const defaultSeparator = (
    <svg className="h-4 w-4 text-neutral-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
    </svg>
  );

  return (
    <nav className={cn('flex items-center gap-2 text-sm', className)} aria-label="Breadcrumb">
      <ol className="flex items-center gap-2 flex-wrap">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-2">
            {index > 0 && <span className="flex-shrink-0" aria-hidden="true">{separator ?? defaultSeparator}</span>}
            {item.current ? (
              <span className="text-neutral-900 dark:text-neutral-100 font-medium" aria-current="page">
                {item.label}
              </span>
            ) : item.href ? (
              <Link to={item.href} className="text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200 transition-colors">
                {item.label}
              </Link>
            ) : (
              <span className="text-neutral-500 dark:text-neutral-400">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}