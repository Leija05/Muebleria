import type { ReactNode } from 'react';
import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@lib/utils/cn';

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
  className?: string;
}

const positionClasses = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

const arrowClasses = {
  top: 'top-full left-1/2 -translate-x-1/2 border-t-neutral-900 dark:border-t-neutral-800',
  bottom: 'bottom-full left-1/2 -translate-x-1/2 border-b-neutral-900 dark:border-b-neutral-800',
  left: 'left-full top-1/2 -translate-y-1/2 border-l-neutral-900 dark:border-l-neutral-800',
  right: 'right-full top-1/2 -translate-y-1/2 border-r-neutral-900 dark:border-r-neutral-800',
};

export function Tooltip({ content, children, position = 'top', delay = 200, className }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setIsVisible(true), delay);
  };

  const hideTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setIsVisible(false);
  };

  const tooltipContent = isVisible ? (
    <div
      className={cn(
        'absolute z-50 px-2 py-1.5 text-xs font-medium text-white bg-neutral-900 dark:bg-neutral-950 rounded shadow-lg',
        'whitespace-nowrap animate-in fade-in-0 zoom-in-95',
        positionClasses[position],
        className
      )}
      role="tooltip"
    >
      {content}
      <div
        className={cn(
          'absolute w-0 h-0 border-4 border-transparent',
          arrowClasses[position]
        )}
        aria-hidden="true"
      />
    </div>
  ) : null;

  return (
    <div className="relative inline-block" onMouseEnter={showTooltip} onMouseLeave={hideTooltip} onFocus={showTooltip} onBlur={hideTooltip}>
      {typeof children === 'function' ? (children as (props: { isVisible: boolean }) => ReactNode)({ isVisible }) : children}
      {createPortal(tooltipContent, document.body)}
    </div>
  );
}

interface HoverCardProps {
  trigger: ReactNode;
  content: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

export function HoverCard({ trigger, content, position = 'bottom', className }: HoverCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseEnter = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setIsOpen(true), 100);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setIsOpen(false), 100);
  };

  const cardContent = isOpen ? (
    <div
      className={cn(
        'absolute z-50 w-72 px-3 py-2 text-sm bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 rounded-lg shadow-lg animate-in',
        positionClasses[position],
        className
      )}
    >
      {content}
    </div>
  ) : null;

  return (
    <div className="relative inline-block" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      {trigger}
      {createPortal(cardContent, document.body)}
    </div>
  );
}