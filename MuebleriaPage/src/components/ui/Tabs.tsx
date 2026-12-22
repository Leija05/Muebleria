import type { ReactNode } from 'react';
import { useState, createContext, useContext } from 'react';
import { cn } from '@lib/utils/cn';

interface TabsProps {
  defaultValue: string;
  value?: string;
  onChange?: (value: string) => void;
  children: ReactNode;
  className?: string;
  variant?: 'line' | 'enclosed' | 'soft';
  orientation?: 'horizontal' | 'vertical';
}

interface TabsListProps {
  children: ReactNode;
  className?: string;
}

interface TabsTriggerProps {
  value: string;
  children: ReactNode;
  disabled?: boolean;
  className?: string;
}

interface TabsContentProps {
  value: string;
  children: ReactNode;
  className?: string;
}

const triggerVariants = {
  line: 'border-b-2 -mb-px rounded-t-md',
  enclosed: 'rounded-md border border-transparent',
  soft: 'rounded-lg',
};

export function Tabs({ defaultValue, value, onChange, children, className, variant = 'line', orientation = 'horizontal' }: TabsProps) {
  const [internalValue, setInternalValue] = useState(value ?? defaultValue);
  const activeValue = value ?? internalValue;

  const handleChange = (newValue: string) => {
    if (value === undefined) setInternalValue(newValue);
    onChange?.(newValue);
  };

  return (
    <TabsContext.Provider value={{ activeValue, onChange: handleChange, variant, orientation }}>
      <div className={cn(className)}>{children}</div>
    </TabsContext.Provider>
  );
}

const TabsContext = createContext<{
  activeValue: string;
  onChange: (value: string) => void;
  variant: 'line' | 'enclosed' | 'soft';
  orientation: 'horizontal' | 'vertical';
} | null>(null);

function useTabsContext() {
  const context = useContext(TabsContext);
  if (!context) throw new Error('Tabs components must be used within Tabs');
  return context;
}

export function TabsList({ children, className }: TabsListProps) {
  const { orientation } = useTabsContext();
  return (
    <div
      role="tablist"
      aria-orientation={orientation}
      className={cn(
        'flex gap-1 overflow-x-auto scrollbar-thin',
        orientation === 'horizontal' ? 'border-b border-neutral-200 dark:border-neutral-800' : 'flex-col',
        className
      )}
    >
      {children}
    </div>
  );
}

export function TabsTrigger({ value, children, disabled, className }: TabsTriggerProps) {
  const { activeValue, onChange, variant, orientation } = useTabsContext();
  const isActive = activeValue === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      aria-controls={`panel-${value}`}
      id={`tab-${value}`}
      disabled={disabled}
      onClick={() => !disabled && onChange(value)}
      className={cn(
        'px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        variant === 'line' && (isActive
          ? 'border-primary-700 text-primary-700 dark:border-primary-400 dark:text-primary-300'
          : 'border-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:border-neutral-300 dark:hover:border-neutral-700'),
        variant === 'soft' && (isActive
          ? 'bg-white dark:bg-neutral-900 text-primary-700 dark:text-primary-300 shadow-xs'
          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/70'),
        variant === 'enclosed' && (isActive
          ? 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-primary-700 dark:text-primary-300 shadow-xs'
          : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'),
        triggerVariants[variant],
        orientation === 'vertical' && 'w-full text-left',
        className
      )}
    >
      {children}
    </button>
  );
}

export function TabsContent({ value, children, className }: TabsContentProps) {
  const { activeValue } = useTabsContext();
  if (activeValue !== value) return null;

  return (
    <div
      role="tabpanel"
      id={`panel-${value}`}
      aria-labelledby={`tab-${value}`}
      className={cn('mt-4 animate-in', className)}
    >
      {children}
    </div>
  );
}
