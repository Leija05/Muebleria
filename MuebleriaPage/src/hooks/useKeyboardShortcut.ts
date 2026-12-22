import { useEffect, useCallback } from 'react';

export function useKeyboardShortcut(
  key: string,
  callback: () => void,
  options: { ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean; preventDefault?: boolean | ((event: KeyboardEvent) => boolean) } = {}
): void {
  const { ctrl = false, alt = false, shift = false, meta = false, preventDefault = true } = options;

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === key.toLowerCase() &&
        event.ctrlKey === ctrl &&
        event.altKey === alt &&
        event.shiftKey === shift &&
        (event.metaKey || event.ctrlKey) === meta
      ) {
        const shouldPrevent = typeof preventDefault === 'function' ? preventDefault(event) : preventDefault;
        if (shouldPrevent) event.preventDefault();
        callback();
      }
    },
    [key, ctrl, alt, shift, meta, preventDefault, callback]
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}

export function useGlobalShortcuts(shortcuts: Record<string, () => void>) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const isInput = event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        event.target instanceof HTMLSelectElement ||
        (event.target as HTMLElement)?.isContentEditable;

      if (isInput && key !== 'escape') return;

      const action = shortcuts[key];
      if (action) {
        event.preventDefault();
        action();
      }
    };

    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [shortcuts]);
}