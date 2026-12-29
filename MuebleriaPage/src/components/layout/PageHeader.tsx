import type { ReactNode } from 'react';
import { cn } from '@lib/utils/cn';
import { Tabs, TabsList, TabsTrigger } from '@components/ui/Tabs';

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  tabs?: { value: string; label: string }[];
  activeTab?: string;
  onTabChange?: (value: string) => void;
  className?: string;
}

export function PageHeader({ title, description, actions, tabs, activeTab, onTabChange, className }: PageHeaderProps) {
  const firstTabValue = tabs?.[0]?.value;

  return (
    <div className={cn('mb-7', className)}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
        <div className="min-w-0">
          <h1 className="text-[1.65rem] sm:text-[1.9rem] font-bold tracking-[-0.035em] text-neutral-900 dark:text-neutral-100">{title}</h1>
          {description && <p className="mt-2 max-w-3xl text-[13px] leading-6 text-neutral-500 dark:text-neutral-400">{description}</p>}
        </div>
        {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">{actions}</div>}
      </div>
      {tabs && tabs.length > 0 && firstTabValue && (
        <Tabs defaultValue={activeTab ?? firstTabValue} value={activeTab} onChange={onTabChange}>
          <TabsList className="bg-neutral-100 dark:bg-neutral-800 rounded-lg p-1 w-fit">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="px-4 py-2 text-sm">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
    </div>
  );
}

interface SectionHeaderProps {
  title: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({ title, action, className }: SectionHeaderProps) {
  return (
    <div className={cn('flex items-center justify-between gap-4 mb-4', className)}>
      <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">{title}</h2>
      {action && <div>{action}</div>}
    </div>
  );
}
