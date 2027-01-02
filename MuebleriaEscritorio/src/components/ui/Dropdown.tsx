import type { ReactNode } from 'react';
import { useState, useRef, useEffect, useCallback } from 'react';
import { cn } from '@lib/utils/cn';
import { ChevronDown } from 'lucide-react';
import { createPortal } from 'react-dom';

export interface DropdownItem {
  label: string;
  value: string;
  icon?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
  shortcut?: string;
}

interface DropdownTriggerProps {
  isOpen: boolean;
  ref: React.RefObject<HTMLButtonElement>;
  onClick: () => void;
}

interface DropdownProps {
  trigger: ReactNode | ((props: DropdownTriggerProps) => ReactNode);
  items: DropdownItem[];
  onSelect: (value: string) => void;
  align?: 'left' | 'right';
  className?: string;
  disabled?: boolean;
}

export function Dropdown({ trigger, items, onSelect, align = 'right', className, disabled }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; minWidth: number }>({
    top: 0,
    left: 0,
    minWidth: 180,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [focusedIndex, setFocusedIndex] = useState(-1);

  const updatePosition = useCallback(() => {
    const anchor = triggerRef.current ?? containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const menuWidth = Math.max(192, rect.width);
    const left =
      align === 'right'
        ? Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth))
        : Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.left));
    const top = Math.min(window.innerHeight - 16, rect.bottom + 6);
    setCoords({ top, left, minWidth: menuWidth });
  }, [align]);

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        dropdownRef.current?.contains(target) ||
        containerRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleWindowChange = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        return;
      }

      const enabledIndices: number[] = [];
      items.forEach((item, i) => {
        if (!item.disabled) enabledIndices.push(i);
      });
      if (enabledIndices.length === 0) return;

      const firstEnabled = enabledIndices[0]!;
      const lastEnabled = enabledIndices[enabledIndices.length - 1]!;

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault();
          setFocusedIndex((prev) => {
            const nextEnabled = enabledIndices.find((i) => i > prev);
            return nextEnabled ?? firstEnabled;
          });
          break;
        case 'ArrowUp':
          event.preventDefault();
          setFocusedIndex((prev) => {
            const prevEnabled = [...enabledIndices].reverse().find((i) => i < prev);
            return prevEnabled ?? lastEnabled;
          });
          break;
        case 'Enter':
          if (focusedIndex >= 0 && focusedIndex < items.length) {
            event.preventDefault();
            const item = items[focusedIndex]!;
            if (!item.disabled) {
              onSelect(item.value);
              setIsOpen(false);
            }
          }
          break;
        case 'Tab':
          setIsOpen(false);
          break;
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, items, focusedIndex, onSelect]);

  const handleItemClick = (value: string, itemDisabled: boolean) => {
    if (!itemDisabled) {
      onSelect(value);
      setIsOpen(false);
    }
  };

  const toggleOpen = () => {
    if (disabled) return;
    setIsOpen((prev) => {
      if (!prev) setFocusedIndex(-1);
      return !prev;
    });
  };

  const dropdownContent = (
    <div
      ref={dropdownRef}
      style={{ top: coords.top, left: coords.left, minWidth: coords.minWidth }}
      className={cn(
        'fixed z-[1300] bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-lg animate-in py-1',
        className
      )}
      role="menu"
    >
      <ul role="listbox">
        {items.map((item, index) => (
          <li key={item.value} role="option" aria-selected={index === focusedIndex} aria-disabled={item.disabled}>
            <button
              type="button"
              onClick={() => handleItemClick(item.value, item.disabled ?? false)}
              disabled={item.disabled}
              className={cn(
                'w-full px-3 py-2 text-sm flex items-center gap-2.5 text-left transition-colors',
                'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800',
                'focus:outline-none focus:bg-neutral-100 dark:focus:bg-neutral-800',
                item.disabled && 'opacity-50 cursor-not-allowed',
                index === focusedIndex && 'bg-neutral-100 dark:bg-neutral-800',
                item.danger && 'text-error-DEFAULT dark:text-error-light hover:bg-error-bg/70 dark:hover:bg-error-bgDark/50'
              )}
              tabIndex={index === focusedIndex ? 0 : -1}
            >
              {item.icon && <span className="h-4 w-4 flex-shrink-0 flex items-center justify-center" aria-hidden="true">{item.icon}</span>}
              <span className="flex-1 truncate">{item.label}</span>
              {item.shortcut && (
                <kbd className="px-1.5 py-0.5 text-xs bg-neutral-100 dark:bg-neutral-800 rounded text-neutral-500 dark:text-neutral-400 font-mono">
                  {item.shortcut}
                </kbd>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  const triggerElement =
    typeof trigger === 'function' ? (
      trigger({ isOpen, ref: triggerRef, onClick: toggleOpen })
    ) : (
      <button
        ref={triggerRef}
        onClick={toggleOpen}
        className="inline-flex items-center"
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        {trigger}
      </button>
    );

  return (
    <div ref={containerRef} className="inline-block">
      {triggerElement}
      {isOpen && typeof document !== 'undefined' && createPortal(dropdownContent, document.body)}
    </div>
  );
}

interface SelectDropdownProps {
  value: string;
  placeholder: string;
  items: DropdownItem[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  leftIcon?: ReactNode;
}

export function SelectDropdown({ value, placeholder, items, onChange, disabled, className, leftIcon }: SelectDropdownProps) {
  const selectedItem = items.find((i) => i.value === value);

  return (
    <Dropdown
      trigger={({ isOpen, ref, onClick }: DropdownTriggerProps) => (
        <button
          ref={ref}
          onClick={onClick}
          disabled={disabled}
          className={cn(
            'w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-md',
            'focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent',
            'disabled:bg-neutral-100 disabled:text-neutral-500 disabled:cursor-not-allowed',
            'dark:bg-neutral-900 dark:border-neutral-600 dark:focus:ring-primary-400',
            'dark:disabled:bg-neutral-800 dark:disabled:text-neutral-400',
            className
          )}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          type="button"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 truncate">
              {leftIcon && <span aria-hidden="true">{leftIcon}</span>}
              <span className={value ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400 dark:text-neutral-500'}>
                {value ? selectedItem?.label : placeholder}
              </span>
            </div>
            <ChevronDown className={cn('h-4 w-4 text-neutral-400 transition-transform flex-shrink-0', isOpen && 'rotate-180')} aria-hidden="true" />
          </div>
        </button>
      )}
      items={items}
      onSelect={onChange}
      disabled={disabled}
    />
  );
}

interface ActionDropdownProps {
  items: (DropdownItem & { onClick?: () => void })[];
  trigger: ReactNode;
  align?: 'left' | 'right';
}

export function ActionDropdown({ items, trigger, align = 'right' }: ActionDropdownProps) {
  return (
    <Dropdown
      trigger={trigger}
      items={items.map(({ onClick: _onClick, ...item }) => item)}
      onSelect={(value) => {
        const item = items.find((i) => i.value === value);
        item?.onClick?.();
      }}
      align={align}
    />
  );
}
